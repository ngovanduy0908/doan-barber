import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { monthOf, vnDate } from "@/lib/dates";
import { isMonth } from "@/lib/payroll";
import { getShopSetting } from "@/lib/shop-setting";
import { getPayroll } from "./data";
import { PayrollView } from "./payroll-view";

export const metadata: Metadata = { title: "Bảng lương – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function PayrollPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <PayrollData searchParams={searchParams} />
    </Suspense>
  );
}

async function PayrollData({ searchParams }: { searchParams: Search }) {
  await connection();
  await requireRole(["ADMIN"]);
  const { month: wanted } = await searchParams;
  const today = vnDate();
  const month = isMonth(wanted) && wanted <= monthOf(today) ? wanted : monthOf(today);
  const [{ locked, slips }, { afterHours }, branches] = await Promise.all([
    getPayroll(month),
    getShopSetting(),
    prisma.branch.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, attendanceBonus: true } }),
  ]);
  return <PayrollView key={month} month={month} today={today} locked={locked} slips={slips} rules={{ ...afterHours, branches }} />;
}
