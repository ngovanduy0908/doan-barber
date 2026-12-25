import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { diffDays, fromDb, monthBounds, monthOf, toDb, vnDate } from "@/lib/dates";
import { formatDateTime } from "@/lib/format";
import { decidable, SHIFT_VIEW_ROLES } from "@/lib/permissions";
import { getWorkRules } from "@/lib/work-rules";
import { LeaveView } from "./leave-view";
import type { LeaveRow } from "./types";

export const metadata: Metadata = { title: "Xin nghỉ – Đoàn Barber" };

export default function LeavePage() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <LeaveData />
    </Suspense>
  );
}

const include = { user: { select: { fullName: true, homeBranch: { select: { name: true } } } }, decidedBy: { select: { fullName: true } } } as const;

async function LeaveData() {
  await connection();
  const user = await getCurrentUser();
  const today = vnDate();
  const month = monthBounds(monthOf(today));
  const year = today.slice(0, 4);
  const decides = SHIFT_VIEW_ROLES.includes(user.role);
  const asks = user.role !== "ADMIN" && !!user.homeBranchId;
  const others = { user: decidable(user) };

  const [rules, pending, decided, mine, monthly, annual] = await Promise.all([
    getWorkRules(),
    decides ? prisma.leaveRequest.findMany({ where: { ...others, status: "PENDING" }, orderBy: { fromDate: "asc" }, include }) : [],
    decides ? prisma.leaveRequest.findMany({ where: { ...others, status: { in: ["APPROVED", "REJECTED"] } }, orderBy: { decidedAt: "desc" }, take: 20, include }) : [],
    asks ? prisma.leaveRequest.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20, include }) : [],
    prisma.dayOff.count({ where: { userId: user.id, type: "MONTHLY", offDate: { gte: toDb(month.from), lte: toDb(month.to) } } }),
    prisma.dayOff.count({ where: { userId: user.id, type: "ANNUAL", offDate: { gte: toDb(`${year}-01-01`), lte: toDb(`${year}-12-31`) } } }),
  ]);
  const toRow = (r: (typeof mine)[number]): LeaveRow => {
    const [from, to] = [fromDb(r.fromDate), fromDb(r.toDate)];
    return {
      id: r.id,
      name: r.user.fullName,
      branch: r.user.homeBranch?.name ?? null,
      type: r.type,
      from,
      to,
      days: diffDays(from, to) + 1,
      reason: r.reason,
      status: r.status,
      reply: r.reply,
      decidedBy: r.decidedBy?.fullName ?? null,
      sentAt: formatDateTime(r.createdAt),
    };
  };

  return (
    <LeaveView
      today={today}
      rules={rules}
      showBranch={user.role === "ADMIN"}
      decide={decides ? { pending: pending.map(toRow), decided: decided.map(toRow) } : null}
      own={asks ? { rows: mine.map(toRow), monthly, annual } : null}
    />
  );
}
