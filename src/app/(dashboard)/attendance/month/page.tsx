import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { getMonthAttendance } from "@/lib/attendance-month";
import { requireRole } from "@/lib/auth";
import { monthOf, vnDate } from "@/lib/dates";
import { isMonth } from "@/lib/payroll";
import { SHIFT_VIEW_ROLES } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { getWorkRules } from "@/lib/work-rules";
import { MonthView } from "./month-view";

export const metadata: Metadata = { title: "Chuyên cần theo tháng – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function AttendanceMonthPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <MonthData searchParams={searchParams} />
    </Suspense>
  );
}

async function MonthData({ searchParams }: { searchParams: Search }) {
  await connection();
  const viewer = await requireRole(SHIFT_VIEW_ROLES);
  const isAdmin = viewer.role === "ADMIN";
  const current = monthOf(vnDate());
  const { month: wanted } = await searchParams;
  const month = isMonth(wanted) && wanted <= current ? wanted : current;
  const [people, branches, rules] = await Promise.all([
    getMonthAttendance(month, isAdmin ? {} : { homeBranchId: viewer.homeBranchId ?? "__none__" }),
    isAdmin ? prisma.branch.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true } }) : [],
    getWorkRules(),
  ]);
  return <MonthView key={month} people={people} branches={branches} month={month} isCurrent={month === current} grace={rules.lateGrace} />;
}
