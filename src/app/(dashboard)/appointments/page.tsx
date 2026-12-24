import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { CalendarOff } from "lucide-react";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { AutoRefresh } from "@/components/overview/auto-refresh";
import { prisma } from "@/lib/prisma";
import { slots } from "@/lib/appointments";
import { getCurrentUser } from "@/lib/auth";
import { addDays, dateRange, fromDb, isDate, mondayOf, toDb, vnDate } from "@/lib/dates";
import { AppointmentsView } from "./appointments-view";
import { getAppointments, getBookingAccess, visibleTo } from "./data";

export const metadata: Metadata = { title: "Lịch hẹn – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function AppointmentsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <AppointmentsData searchParams={searchParams} />
    </Suspense>
  );
}

async function AppointmentsData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await getCurrentUser();
  const sp = await searchParams;
  const { branches, branch, reason, canAct } = await getBookingAccess(user, sp.branch);
  if (!branch) {
    return (
      <div className="flex flex-col gap-5 p-4 sm:p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Lịch hẹn</h1>
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-16 text-center">
          <CalendarOff className="size-8 text-muted-foreground" />
          <p className="max-w-md">{reason}</p>
        </div>
      </div>
    );
  }

  const today = vnDate();
  const date = isDate(sp.date) ? sp.date : today;
  const monday = mondayOf(date);
  const [rows, counts, services, hours] = await Promise.all([
    getAppointments(user, branch.id, date),
    prisma.appointment.groupBy({
      by: ["date"],
      where: { branchId: branch.id, date: { gte: toDb(monday), lte: toDb(addDays(monday, 6)) }, status: { in: ["BOOKED", "ARRIVED"] }, ...visibleTo(user) },
      _count: true,
    }),
    prisma.service.findMany({ where: { isActive: true }, orderBy: [{ category: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, durationMinutes: true } }),
    prisma.branch.findUniqueOrThrow({ where: { id: branch.id }, select: { openTime: true, closeTime: true } }),
  ]);

  return (
    <>
      <AppointmentsView
        key={`${branch.id}${date}`}
        branches={branches.map(({ id, name }) => ({ id, name }))}
        branchId={branch.id}
        date={date}
        today={today}
        week={dateRange(monday, addDays(monday, 6)).map((d) => ({ date: d, count: counts.find((c) => fromDb(c.date) === d)?._count ?? 0 }))}
        rows={rows}
        canAct={canAct}
        services={services}
        slots={slots(hours.openTime, hours.closeTime)}
      />
      <AutoRefresh />
    </>
  );
}
