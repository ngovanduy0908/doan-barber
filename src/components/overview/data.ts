import "server-only";
import { prisma } from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth";
import { totalsOf } from "@/app/(dashboard)/reports/data";
import { LATE_AFTER, toMinutes } from "@/lib/appointments";
import { addDays, fromDb, toDb, vnDate, vnDateTime, vnTime } from "@/lib/dates";
import { billCode } from "@/lib/billing";
import { decidable, overtimeScope } from "@/lib/permissions";
import { CANCEL_PENDING, planOf, planSelect } from "@/lib/pos-access";
import { previousRange } from "@/lib/report-range";
import { getWorkRules } from "@/lib/work-rules";

export const LONG_WAIT = 30; // phút

/** Số liệu hôm nay. Quản lý chỉ thấy chi nhánh mình */
export async function getOverview(user: CurrentUser) {
  const now = new Date();
  const today = vnDate(now);
  const isAdmin = user.role === "ADMIN";
  const mine = user.homeBranchId ?? "__none__";
  const inBranch = isAdmin ? {} : { branchId: mine };
  const branchId = isAdmin ? null : mine;
  const range = { from: today, to: today };
  const previous = previousRange(range);

  const span = { gte: toDb(today), lte: toDb(addDays(today, 7)) };
  const [weekAhead, offAhead] = [{ workDate: span }, { offDate: span }];

  const [rules, branches, totals, before, bills, open, tickets, users, stocks, booked, leaves, lates, clocked, overtime, wrong] = await Promise.all([
    getWorkRules(),
    prisma.branch.findMany({ where: isAdmin ? {} : { id: mine }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, isActive: true } }),
    totalsOf({ range, branchId }),
    totalsOf({ range: previous, branchId }, vnDateTime(previous.to, vnTime(now))),
    prisma.bill.groupBy({ by: ["branchId"], where: { ...inBranch, businessDate: toDb(today), status: "PAID" }, _count: true, _sum: { total: true } }),
    prisma.bill.groupBy({ by: ["branchId", "businessDate"], where: { ...inBranch, status: "PAID", cashCloseId: null }, orderBy: { businessDate: "asc" }, _count: true }),
    prisma.queueTicket.findMany({ where: { ...inBranch, businessDate: toDb(today), status: { in: ["WAITING", "SERVING"] } }, select: { branchId: true, status: true, createdAt: true } }),
    prisma.user.findMany({
      where: { isActive: true, role: { not: "ADMIN" }, ...(!isAdmin && { OR: [{ homeBranchId: mine }, { shifts: { some: { branchId: mine, workDate: toDb(today) } } }] }) },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, fullName: true, role: true, position: true, homeBranchId: true, ...planSelect(today) },
    }),
    prisma.productStock.findMany({
      where: { ...inBranch, branch: { isActive: true }, product: { isActive: true } },
      orderBy: { quantity: "asc" },
      select: { id: true, quantity: true, branch: { select: { name: true } }, product: { select: { name: true, lowStockAt: true } } },
    }),
    // Khách hẹn 7 ngày tới, để nhắc khi thợ lại xin nghỉ đúng hôm đó
    prisma.appointment.findMany({
      where: { ...inBranch, status: "BOOKED", date: { gte: toDb(today), lte: toDb(addDays(today, 7)) } },
      orderBy: [{ date: "asc" }, { time: "asc" }],
      select: { id: true, branchId: true, date: true, time: true, customerName: true, wantedStaff: { select: { id: true, fullName: true, isActive: true, homeBranchId: true, shifts: { where: weekAhead }, daysOff: { where: offAhead, select: { type: true, note: true, offDate: true } } } } },
    }),
    prisma.leaveRequest.count({ where: { status: "PENDING", user: decidable(user) } }),
    prisma.payEntry.findMany({ where: { type: "LATE", date: toDb(today) }, select: { userId: true } }),
    prisma.attendance.findMany({ where: { date: toDb(today) }, select: { userId: true, branchId: true, inAt: true } }),
    prisma.bill.count({ where: { ...overtimeScope(user), overtime: "PENDING", status: "PAID" } }),
    prisma.bill.findMany({
      where: { ...inBranch, ...CANCEL_PENDING, status: "PAID" },
      orderBy: { cancelAskedAt: "asc" },
      select: { id: true, number: true, businessDate: true, branchId: true, cancelAskReason: true, cancelAskedBy: { select: { fullName: true } } },
    }),
  ]);

  const people = users.map((u) => ({ ...u, plan: planOf(u, rules) }));
  const nowMinutes = toMinutes(vnTime(now));
  const appointments = booked.map((a) => {
    const date = fromDb(a.date);
    const w = a.wantedStaff;
    const plan = w && planOf({ ...w, shifts: w.shifts.filter((s) => fromDb(s.workDate) === date), daysOff: w.daysOff.filter((d) => fromDb(d.offDate) === date) }, rules);
    return {
      id: a.id,
      branchId: a.branchId,
      date,
      time: a.time,
      name: a.customerName,
      late: date === today ? nowMinutes - toMinutes(a.time) : 0,
      /** Thợ khách chọn không làm ở đó hôm ấy */
      without: w && !(w.isActive && plan?.kind === "WORK" && plan.branchId === a.branchId) ? w.fullName : null,
    };
  });
  const clockIn = (id: string) => {
    const c = clocked.find((x) => x.userId === id);
    return c ? vnTime(c.inAt) : null;
  };
  const nameOf = (id: string) => branches.find((b) => b.id === id)?.name ?? "chi nhánh khác";
  const waitOf = (id?: string) => {
    const waiting = tickets.filter((t) => t.status === "WAITING" && (!id || t.branchId === id));
    return {
      waiting: waiting.length,
      longest: Math.max(0, ...waiting.map((t) => Math.floor((now.getTime() - t.createdAt.getTime()) / 60_000))),
      serving: tickets.filter((t) => t.status === "SERVING" && (!id || t.branchId === id)).length,
    };
  };

  // Chi nhánh đã có người chấm công hôm nay mới nhắc: nơi chưa dùng chấm công thì không làm phiền
  const clockOf = (id: string) => {
    const here = people.filter((p) => p.plan?.kind === "WORK" && p.plan.branchId === id);
    const used = clocked.some((c) => c.branchId === id);
    const overdue = (start: string, end: string) => nowMinutes > toMinutes(start) + rules.lateGrace && nowMinutes < toMinutes(end);
    return {
      missing: used ? here.filter((p) => p.plan?.kind === "WORK" && overdue(p.plan.start, p.plan.end) && !clocked.some((c) => c.userId === p.id)).map((p) => p.fullName) : [],
      lateToday: here.filter((p) => lates.some((l) => l.userId === p.id)).map((p) => p.fullName),
    };
  };

  return {
    today,
    closed: vnTime(now) >= rules.workEnd,
    revenue: { now: totals.revenue, was: before.revenue },
    bills: { now: totals.bills, was: before.bills },
    queue: waitOf(),
    bookedToday: appointments.filter((a) => a.date === today).length,
    lateAppointments: appointments.filter((a) => a.late >= LATE_AFTER),
    orphaned: appointments.filter((a) => a.without),
    branches: branches
      .map((b) => {
        const sum = bills.find((x) => x.branchId === b.id);
        const unclosed = open.filter((x) => x.branchId === b.id).map((x) => ({ date: fromDb(x.businessDate), bills: x._count }));
        return {
          ...b,
          revenue: sum?._sum.total ?? 0,
          bills: sum?._count ?? 0,
          ...waitOf(b.id),
          working: people.filter((p) => p.plan?.kind === "WORK" && p.plan.branchId === b.id).length,
          ...clockOf(b.id),
          /** Phiếu chưa chốt ca: của những ngày trước, và của hôm nay */
          oldOpen: unclosed.filter((x) => x.date < today),
          todayOpen: unclosed.find((x) => x.date === today)?.bills ?? 0,
        };
      })
      // Chi nhánh tạm đóng chỉ hiện khi còn việc dở
      .filter((b) => b.isActive || b.bills > 0 || b.oldOpen.length > 0),
    leaves,
    overtime,
    wrong: wrong.map((b) => ({ id: b.id, branchId: b.branchId, date: fromDb(b.businessDate), code: billCode(fromDb(b.businessDate), b.number), by: b.cancelAskedBy?.fullName ?? "", reason: b.cancelAskReason ?? "" })),
    /** Người làm ở chi nhánh của Quản lý hôm nay, để ghi đi muộn */
    working: isAdmin
      ? []
      : people.flatMap((p) =>
          p.plan?.kind === "WORK" && p.plan.branchId === mine && (p.role === "STAFF" || p.role === "CASHIER")
            ? [{ id: p.id, name: p.fullName, position: p.position, start: p.plan.start, late: lates.some((l) => l.userId === p.id), inAt: clockIn(p.id) }]
            : [],
        ),
    off: people.flatMap((p) => (p.plan?.kind === "OFF" ? [{ id: p.id, name: p.fullName, position: p.position, branch: nameOf(p.homeBranchId!), type: p.plan.type }] : [])),
    moved: people.flatMap((p) => (p.plan?.kind === "WORK" && p.plan.branchId !== p.homeBranchId ? [{ id: p.id, name: p.fullName, to: nameOf(p.plan.branchId) }] : [])),
    lowStock: stocks.filter((s) => s.quantity <= s.product.lowStockAt).map((s) => ({ id: s.id, name: s.product.name, branch: s.branch.name, quantity: s.quantity })),
  };
}
