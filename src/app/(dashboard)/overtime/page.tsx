import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { requireRole } from "@/lib/auth";
import { billCode, commissionOf } from "@/lib/billing";
import { fromDb, longDay, monthBounds, monthOf, toDb, vnDate, vnTime } from "@/lib/dates";
import { formatDateTime } from "@/lib/format";
import { isMonth } from "@/lib/payroll";
import { OVERTIME_ROLES, overtimeScope } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getShopSetting } from "@/lib/shop-setting";
import { OvertimeView } from "./overtime-view";
import type { OvertimeRow } from "./types";

export const metadata: Metadata = { title: "Duyệt ngoài giờ – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function OvertimePage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <OvertimeData searchParams={searchParams} />
    </Suspense>
  );
}

const include = {
  branch: { select: { name: true } },
  createdBy: { select: { fullName: true } },
  overtimeBy: { select: { fullName: true } },
  lines: { orderBy: { sort: "asc" as const }, include: { service: { select: { durationMinutes: true } }, staff: { include: { user: { select: { fullName: true } } } } } },
};

async function OvertimeData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await requireRole(OVERTIME_ROLES);
  const current = monthOf(vnDate());
  const { month: wanted } = await searchParams;
  const month = isMonth(wanted) && wanted <= current ? wanted : current;
  const { from, to } = monthBounds(month);
  const scope = { ...overtimeScope(user), status: "PAID" as const };

  const [pending, decided, own, lock, { afterHours }] = await Promise.all([
    prisma.bill.findMany({ where: { ...scope, overtime: "PENDING" }, orderBy: { createdAt: "asc" }, include }),
    prisma.bill.findMany({ where: { ...scope, overtime: { in: ["APPROVED", "REJECTED"] }, businessDate: { gte: toDb(from), lte: toDb(to) } }, orderBy: { createdAt: "desc" }, include }),
    // Phiếu của chính Quản lý: Admin mới duyệt được
    user.role === "ADMIN" ? 0 : prisma.bill.count({ where: { status: "PAID", overtime: "PENDING", OR: [{ createdById: user.id }, { lines: { some: { staff: { some: { userId: user.id } } } } }] } }),
    prisma.payrollLock.findUnique({ where: { month }, select: { month: true } }),
    getShopSetting(),
  ]);

  const toRow = (b: (typeof pending)[number]): OvertimeRow => {
    const date = fromDb(b.businessDate);
    const staff = new Map<string, OvertimeRow["staff"][number]>();
    for (const l of b.lines)
      for (const s of l.staff) {
        const sum = staff.get(s.userId) ?? { name: s.user.fullName, regular: 0, overtime: 0 };
        sum.regular += commissionOf(l.amount, s.regularRate ?? s.ratePercent);
        sum.overtime += commissionOf(l.amount, s.overtimeRate ?? s.ratePercent);
        staff.set(s.userId, sum);
      }
    const took = Math.max(0, Math.round((b.createdAt.getTime() - b.startedAt.getTime()) / 60_000));
    const usual = Math.max(0, ...b.lines.map((l) => l.service?.durationMinutes ?? 0));
    return {
      id: b.id,
      code: billCode(date, b.number),
      day: longDay(date),
      branchId: b.branchId,
      branch: b.branch.name,
      status: b.overtime!,
      createdBy: b.createdBy.fullName,
      startedAt: vnTime(b.startedAt),
      createdAt: vnTime(b.createdAt),
      work: b.lines.map((l) => (l.quantity > 1 ? `${l.name} x${l.quantity}` : l.name)).join(", "),
      total: b.total,
      staff: [...staff.values()],
      flag: took * 2 < usual ? `Mới ${took} phút đã lên phiếu, dịch vụ này thường mất ${usual} phút. Có thể khách ngồi ghế trước ${afterHours.from}.` : null,
      decided: b.overtimeBy && b.overtimeAt ? `${b.overtimeBy.fullName}, ${formatDateTime(b.overtimeAt)}` : null,
      note: b.overtimeNote,
    };
  };

  return <OvertimeView key={month} month={month} isCurrent={month === current} locked={!!lock} from={afterHours.from} pending={pending.map(toRow)} decided={decided.map(toRow)} own={own} showBranch={user.role === "ADMIN"} />;
}
