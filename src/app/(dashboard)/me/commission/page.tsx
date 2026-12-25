import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { MonthSwitch } from "@/components/dashboard/month-switch";
import { requireRole } from "@/lib/auth";
import { billCode, commissionOf } from "@/lib/billing";
import { fromDb, longDay, monthBounds, monthOf, toDb, vnDate, vnTime } from "@/lib/dates";
import { isMonth } from "@/lib/payroll";
import { prisma } from "@/lib/prisma";
import { CommissionList, type CommissionRow } from "./commission-list";

export const metadata: Metadata = { title: "Hoa hồng từng phiếu – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function CommissionPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <Commission searchParams={searchParams} />
    </Suspense>
  );
}

// Chỉ phần của chính người đang đăng nhập
async function Commission({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await requireRole(["MANAGER", "CASHIER", "STAFF"]);
  const current = monthOf(vnDate());
  const { month: wanted } = await searchParams;
  const month = isMonth(wanted) && wanted <= current ? wanted : current;
  const { from, to } = monthBounds(month);
  const mine = { some: { userId: user.id } };
  const bills = await prisma.bill.findMany({
    where: { status: "PAID", businessDate: { gte: toDb(from), lte: toDb(to) }, lines: { some: { staff: mine } } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      number: true,
      businessDate: true,
      createdAt: true,
      afterHours: true,
      overtime: true,
      overtimeNote: true,
      lines: {
        where: { staff: mine },
        orderBy: { sort: "asc" },
        select: { id: true, name: true, quantity: true, amount: true, productId: true, staff: { where: { userId: user.id }, select: { ratePercent: true, amount: true, overtimeRate: true } } },
      },
    },
  });
  const rows = bills.map<CommissionRow>((b) => {
    const lines = b.lines.map((l) => ({ id: l.id, name: l.quantity > 1 ? `${l.name} x${l.quantity}` : l.name, product: !!l.productId, paid: l.amount, rate: l.staff[0].ratePercent, amount: l.staff[0].amount, overtime: commissionOf(l.amount, l.staff[0].overtimeRate ?? l.staff[0].ratePercent) }));
    return {
      id: b.id,
      code: billCode(fromDb(b.businessDate), b.number),
      when: `${longDay(fromDb(b.businessDate))}, ${vnTime(b.createdAt)}`,
      afterHours: b.afterHours && lines.some((l) => !l.product),
      overtime: b.overtime,
      note: b.overtimeNote,
      amount: lines.reduce((n, l) => n + l.amount, 0),
      ifApproved: lines.reduce((n, l) => n + l.overtime, 0),
      lines,
    };
  });

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/me?month=${month}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" /> Lịch & thu nhập
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Hoa hồng từng phiếu</h1>
        </div>
        <MonthSwitch month={month} isCurrent={month === current} path="/me/commission" />
      </div>
      <CommissionList key={month} rows={rows} />
    </div>
  );
}
