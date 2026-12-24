import "server-only";
import { prisma } from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth";
import { overlaps, toMinutes, toTime } from "@/lib/appointments";
import { toDb, vnDate, vnDateTime } from "@/lib/dates";
import { getQueueAccess, getRoster } from "@/lib/pos-access";
import { canServe, canTakeNumber, runsQueue } from "@/lib/queue";
import type { AppointmentRow } from "./types";

/** Thợ chỉ thấy khách hẹn mình hoặc khách ai làm cũng được */
export const visibleTo = (user: CurrentUser) => (runsQueue(user) ? {} : { OR: [{ wantedStaffId: null }, { wantedStaffId: user.id }] });

/** Chi nhánh đang dùng và có được đặt lịch không. Cùng luật với lấy số */
export async function getBookingAccess(user: CurrentUser, wanted?: unknown) {
  const { branches, reason } = await getQueueAccess(user);
  const branch = branches.find((b) => b.id === wanted) ?? branches[0];
  if (!branch) return { branches, branch: null, reason, canAct: false };
  return { branches, branch, reason, canAct: canTakeNumber(user, await getRoster(branch.id), branch) };
}

export async function getAppointments(user: CurrentUser, branchId: string, date: string): Promise<AppointmentRow[]> {
  const [roster, todayRoster, branch, rows] = await Promise.all([
    getRoster(branchId, date),
    getRoster(branchId),
    prisma.branch.findUniqueOrThrow({ where: { id: branchId }, select: { staffCanBill: true } }),
    prisma.appointment.findMany({
      where: { branchId, date: toDb(date), ...visibleTo(user) },
      orderBy: [{ time: "asc" }, { createdAt: "asc" }],
      include: { wantedStaff: { select: { id: true, fullName: true } }, services: { orderBy: { createdAt: "asc" }, select: { id: true, name: true } } },
    }),
  ]);
  const seesPhone = canTakeNumber(user, todayRoster, branch);
  const now = Date.now();
  const active = rows.filter((r) => r.status === "BOOKED" || r.status === "ARRIVED");
  return rows.map((r) => {
    const problems: string[] = [];
    if (r.status === "BOOKED" && r.wantedStaffId && date >= vnDate()) {
      if (!roster.some((p) => p.id === r.wantedStaffId && canServe(p.position))) problems.push("Thợ này nghỉ hoặc làm nơi khác hôm đó");
      else if (active.some((o) => o.id !== r.id && o.wantedStaffId === r.wantedStaffId && overlaps(o, r))) problems.push("Trùng giờ với khách khác của thợ này");
    }
    return {
      id: r.id,
      time: r.time,
      end: toTime(toMinutes(r.time) + r.minutes),
      minutes: r.minutes,
      status: r.status,
      name: r.customerName,
      phone: seesPhone ? r.phone : null,
      phoneTail: r.phone?.slice(-4) ?? null,
      note: r.note,
      wanted: r.wantedStaff && { id: r.wantedStaff.id, name: r.wantedStaff.fullName },
      services: r.services,
      problems,
      overdue: Math.max(0, Math.floor((now - vnDateTime(date, r.time).getTime()) / 60_000)),
    };
  });
}
