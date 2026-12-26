import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { CalendarOff } from "lucide-react";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toDb, vnDate, vnTime } from "@/lib/dates";
import { POSITION_LABEL } from "@/lib/labels";
import { getQueueAccess, getRoster, staffMayBill } from "@/lib/pos-access";
import { canServe, canTakeNumber, runsQueue } from "@/lib/queue";
import { getShopSetting } from "@/lib/shop-setting";
import { Arrivals } from "../appointments/arrivals";
import { getAppointments } from "../appointments/data";
import { QueueView } from "./queue-view";
import type { QueueRow } from "./types";

export const metadata: Metadata = { title: "Hàng chờ – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function QueuePage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <QueueData searchParams={searchParams} />
    </Suspense>
  );
}

const minutesBetween = (from: Date, to: Date) => Math.max(0, Math.floor((to.getTime() - from.getTime()) / 60_000));

async function QueueData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await getCurrentUser();
  const [{ branches, reason }, { branch: wanted }] = await Promise.all([getQueueAccess(user), searchParams]);
  const branch = branches.find((b) => b.id === wanted) ?? branches[0];
  if (!branch) {
    return (
      <div className="flex flex-col gap-5 p-4 sm:p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Hàng chờ</h1>
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-16 text-center">
          <CalendarOff className="size-8 text-muted-foreground" />
          <p className="max-w-md">{reason}</p>
        </div>
      </div>
    );
  }

  const person = { select: { id: true, fullName: true } } as const;
  const today = vnDate();
  const [roster, booked, tickets, { afterHours }] = await Promise.all([
    getRoster(branch.id),
    getAppointments(user, branch.id, today).then((rows) => rows.filter((a) => a.status === "BOOKED")),
    prisma.queueTicket.findMany({ where: { branchId: branch.id, businessDate: toDb(today) }, orderBy: { number: "asc" }, include: { wantedStaff: person, staff: person, appointment: { select: { time: true } } } }),
    getShopSetting(),
  ]);

  const desk = runsQueue(user);
  const now = new Date();
  const rowsOf = (status: (typeof tickets)[number]["status"]) =>
    tickets
      .filter((t) => t.status === status)
      .map<QueueRow>((t) => ({
        id: t.id,
        number: t.number,
        name: t.customerName,
        phoneTail: t.phone?.slice(-4) ?? null,
        note: t.note,
        bookedAt: t.appointment?.time ?? null,
        wanted: t.wantedStaff && { id: t.wantedStaff.id, name: t.wantedStaff.fullName },
        staff: t.staff && { id: t.staff.id, name: t.staff.fullName },
        minutes: minutesBetween(t.startedAt ?? t.createdAt, now),
        startTime: t.startedAt && vnTime(t.startedAt),
        mine: desk || (t.staffId ?? t.wantedStaffId ?? user.id) === user.id,
      }));
  const serving = rowsOf("SERVING");
  const waits = tickets.flatMap((t) => (t.startedAt ? [minutesBetween(t.createdAt, t.startedAt)] : []));

  const canTake = canTakeNumber(user, roster, branch);
  return (
    <QueueView
      key={branch.id}
      branches={branches.map(({ id, name }) => ({ id, name }))}
      branchId={branch.id}
      selfId={user.id}
      desk={desk}
      canTake={canTake}
      arrivals={booked.length > 0 && <Arrivals rows={booked} canAct={canTake} href={`/appointments?branch=${branch.id}`} />}
      canBill={user.role !== "STAFF" || (!desk && staffMayBill(branch, afterHours.from, now))}
      waiting={rowsOf("WAITING")}
      serving={serving}
      left={rowsOf("LEFT")}
      doneCount={tickets.filter((t) => t.status === "DONE").length}
      averageWait={waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null}
      workers={roster
        .filter((p) => canServe(p.position))
        .map((p) => ({ id: p.id, name: p.name, level: p.level, positionLabel: POSITION_LABEL[p.position!], serving: serving.filter((t) => t.staff?.id === p.id).map((t) => t.number), next: booked.find((a) => a.wanted?.id === p.id)?.time ?? null }))}
    />
  );
}
