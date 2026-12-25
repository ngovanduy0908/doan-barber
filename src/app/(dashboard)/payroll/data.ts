import "server-only";
import { prisma } from "@/lib/prisma";
import { fromDb, monthBounds, toDb } from "@/lib/dates";
import { computeSlip, type Slip } from "@/lib/payroll";
import { getWorkRules } from "@/lib/work-rules";

/** Tính lương trong tháng theo số liệu hiện tại (chưa chốt): mọi người, hoặc một người */
export async function computePayroll(month: string, userId?: string): Promise<Slip[]> {
  const { from, to } = monthBounds(month);
  const range = { gte: toDb(from), lte: toDb(to) };
  const [rules, users, work] = await Promise.all([
    getWorkRules(),
    prisma.user.findMany({
      where: { role: { not: "ADMIN" }, id: userId },
      orderBy: [{ homeBranch: { createdAt: "asc" } }, { position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        fullName: true,
        position: true,
        isActive: true,
        createdAt: true,
        homeBranch: { select: { name: true, attendanceBonus: true } },
        pay: { select: { baseSalary: true, startDate: true, endDate: true } },
        daysOff: { where: { offDate: range }, select: { type: true } },
        payEntries: { where: { date: range }, orderBy: [{ date: "asc" }, { createdAt: "asc" }], select: { id: true, type: true, date: true, amount: true, note: true } },
      },
    }),
    prisma.$queryRaw<{ userId: string; kind: "services" | "afterHours" | "sales"; amount: number; bills: number }[]>`
      SELECT s."userId",
             CASE WHEN l."productId" IS NOT NULL THEN 'sales' WHEN b."afterHours" THEN 'afterHours' ELSE 'services' END AS "kind",
             SUM(s."amount")::float8 AS "amount", COUNT(DISTINCT b."id")::int AS "bills"
      FROM "BillStaff" s JOIN "BillLine" l ON l."id" = s."lineId" JOIN "Bill" b ON b."id" = l."billId"
      WHERE b."status" = 'PAID' AND b."businessDate" BETWEEN ${from}::date AND ${to}::date AND (${userId ?? null}::text IS NULL OR s."userId" = ${userId ?? null}::text)
      GROUP BY 1, 2`,
  ]);

  return users.flatMap((u) => {
    const mine = work.filter((w) => w.userId === u.id);
    const pick = (kind: (typeof work)[number]["kind"]) => {
      const w = mine.find((x) => x.kind === kind);
      return { amount: w?.amount ?? 0, bills: w?.bills ?? 0 };
    };
    const startDate = u.pay?.startDate ? fromDb(u.pay.startDate) : null;
    const endDate = u.pay?.endDate ? fromDb(u.pay.endDate) : null;
    const slip = computeSlip({
      userId: u.id,
      name: u.fullName,
      position: u.position,
      branch: u.homeBranch?.name ?? null,
      isActive: u.isActive,
      month,
      baseSalary: u.pay?.baseSalary ?? null,
      startDate,
      endDate,
      allowedOff: rules.monthlyOffDays,
      off: Object.fromEntries((["MONTHLY", "ANNUAL", "UNPAID", "ABSENT"] as const).map((t) => [t, u.daysOff.filter((d) => d.type === t).length])) as Slip["off"],
      services: pick("services"),
      afterHours: pick("afterHours"),
      sales: pick("sales"),
      attendanceBonus: u.homeBranch?.attendanceBonus ?? 0,
      entries: u.payEntries.map((e) => ({ ...e, date: fromDb(e.date) })),
    });
    if (mine.length || slip.entries.length) return [slip];
    // Chưa vào làm, đã nghỉ, hoặc tài khoản tạo sau tháng này mà không ghi ngày vào làm
    const joinedLater = !startDate && fromDb(u.createdAt) > to;
    return slip.employedDays > 0 && !joinedLater && (u.isActive || (endDate !== null && endDate >= from)) ? [slip] : [];
  });
}

/** Lương của một người. locked = Admin đã chốt, số không đổi nữa */
export async function getSlip(month: string, userId: string): Promise<{ locked: boolean; slip: Slip | null }> {
  const lock = await prisma.payrollLock.findUnique({ where: { month }, select: { slips: { where: { userId }, select: { data: true } } } });
  if (lock) return { locked: true, slip: (lock.slips[0]?.data as unknown as Slip) ?? null };
  return { locked: false, slip: (await computePayroll(month, userId))[0] ?? null };
}

export async function getPayroll(month: string) {
  const lock = await prisma.payrollLock.findUnique({ where: { month }, select: { lockedAt: true, lockedBy: { select: { fullName: true } }, slips: { select: { data: true } } } });
  if (!lock) return { locked: null, slips: await computePayroll(month) };
  const slips = lock.slips.map((s) => s.data as unknown as Slip & { order: number }).sort((a, b) => a.order - b.order);
  return { locked: { at: lock.lockedAt.toISOString(), by: lock.lockedBy.fullName }, slips: slips as Slip[] };
}
