import "server-only";
// Chuyên cần cả tháng: chỉ tính những ngày đã tới, không coi ngày chưa tới là nghỉ
import type { DayOffType, Position } from "@/generated/prisma/enums";
import { toMinutes } from "@/lib/appointments";
import { dateRange, fromDb, monthBounds, toDb, vnDate, vnTime } from "@/lib/dates";
import { planOf } from "@/lib/pos-access";
import { prisma } from "@/lib/prisma";
import { getWorkRules } from "@/lib/work-rules";

export type MonthDay = {
  date: string;
  off: DayOffType | null;
  inAt: string | null;
  outAt: string | null;
  /** Đi muộn có ghi vào bảng lương; số phút 0 = quản lý ghi tay */
  late: boolean;
  lateMinutes: number;
  earlyMinutes: number;
  noOut: boolean;
  /** Có ca, chi nhánh hôm đó có chấm công, mà người này không chấm */
  missing: boolean;
};
export type MonthPerson = {
  id: string;
  name: string;
  position: Position | null;
  branchId: string | null;
  branch: string | null;
  days: MonthDay[];
  worked: number;
  off: number;
  late: number;
  lateMinutes: number;
  early: number;
  earlyMinutes: number;
  noOut: number;
  missing: number;
};

export async function getMonthAttendance(month: string, who: { id?: string; homeBranchId?: string }): Promise<MonthPerson[]> {
  const now = new Date();
  const today = vnDate(now);
  const { from, to } = monthBounds(month);
  const last = to < today ? to : today;
  const range = { gte: toDb(from), lte: toDb(last) };
  const [rules, users, clocked] = await Promise.all([
    getWorkRules(),
    prisma.user.findMany({
      where: { role: { not: "ADMIN" }, ...who },
      orderBy: [{ homeBranch: { createdAt: "asc" } }, { position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        fullName: true,
        position: true,
        isActive: true,
        createdAt: true,
        homeBranchId: true,
        homeBranch: { select: { name: true } },
        pay: { select: { startDate: true, endDate: true } },
        shifts: { where: { workDate: range }, select: { workDate: true, branchId: true, startAt: true, endAt: true, note: true } },
        daysOff: { where: { offDate: range }, select: { offDate: true, type: true, note: true } },
        attendances: { where: { date: range } },
        payEntries: { where: { type: "LATE", date: range }, select: { date: true } },
      },
    }),
    prisma.attendance.findMany({ where: { date: range }, distinct: ["branchId", "date"], select: { branchId: true, date: true } }),
  ]);
  const used = new Set(clocked.map((c) => `${c.branchId}|${fromDb(c.date)}`));

  return users.flatMap((u) => {
    const joined = u.pay?.startDate ? fromDb(u.pay.startDate) : vnDate(u.createdAt);
    const left = u.pay?.endDate ? fromDb(u.pay.endDate) : null;
    const days = dateRange(from, last).flatMap<MonthDay>((date) => {
      const a = u.attendances.find((x) => fromDb(x.date) === date);
      if (!a && (date < joined || (left && date > left))) return [];
      const plan = planOf({ homeBranchId: u.homeBranchId, shifts: u.shifts.filter((s) => fromDb(s.workDate) === date), daysOff: u.daysOff.filter((d) => fromDb(d.offDate) === date) }, rules);
      const work = plan?.kind === "WORK" ? plan : null;
      const over = date < today || (!!work && toMinutes(vnTime(now)) >= toMinutes(work.end));
      return [
        {
          date,
          off: !a && plan?.kind === "OFF" ? plan.type : null,
          inAt: a ? vnTime(a.inAt) : null,
          outAt: a?.outAt ? vnTime(a.outAt) : null,
          late: u.payEntries.some((e) => fromDb(e.date) === date),
          lateMinutes: a?.lateMinutes ?? 0,
          earlyMinutes: a?.earlyMinutes ?? 0,
          noOut: !!a && !a.outAt && over,
          missing: !a && !!work && over && used.has(`${work.branchId}|${date}`),
        },
      ];
    });
    if (!days.some((d) => d.inAt) && (!u.isActive || !days.length)) return [];
    const count = (f: (d: MonthDay) => unknown) => days.filter(f).length;
    return [
      {
        id: u.id,
        name: u.fullName,
        position: u.position,
        branchId: u.homeBranchId,
        branch: u.homeBranch?.name ?? null,
        days: days.reverse(),
        worked: count((d) => d.inAt),
        off: count((d) => d.off),
        late: count((d) => d.late),
        lateMinutes: days.reduce((n, d) => n + (d.late ? d.lateMinutes : 0), 0),
        early: count((d) => d.earlyMinutes),
        earlyMinutes: days.reduce((n, d) => n + d.earlyMinutes, 0),
        noOut: count((d) => d.noOut),
        missing: count((d) => d.missing),
      },
    ];
  });
}
