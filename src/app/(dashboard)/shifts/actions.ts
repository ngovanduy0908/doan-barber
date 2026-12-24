"use server";

// Ghi ngày khác thường: nghỉ, đổi giờ, điều động. Quản lý chỉ xếp người chi nhánh mình.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { addDays, dateRange, dayMonth, diffDays, isDate, isWeekend, monthBounds, monthOf, fromDb, longDay, toDb, vnDate, vnDateTime } from "@/lib/dates";
import { canManage, canTransferStaff } from "@/lib/permissions";
import { DAY_OFF, type WorkRules } from "@/lib/schedule";
import { getWorkRules } from "@/lib/work-rules";
import { fieldErrorsOf, FORM_ERROR, type ActionResult } from "@/lib/validation";
import { DayOffType } from "@/generated/prisma/enums";
import type { SaveDayResult } from "./types";

const MAX_DAYS = 31;
const dateSchema = z.string().refine(isDate, "Chọn ngày");
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ");
const noteSchema = z.string().trim().max(200, "Ghi chú quá dài").transform((s) => s || null);

const daySchema = z
  .object({ userId: z.string(), from: dateSchema, to: dateSchema, note: noteSchema, confirmed: z.boolean() })
  .and(
    z.discriminatedUnion("mode", [
      z.object({ mode: z.literal("WORK"), branchId: z.string(), start: timeSchema, end: timeSchema }),
      z.object({ mode: z.literal("OFF"), type: z.enum(DayOffType) }),
    ]),
  )
  .superRefine((d, ctx) => {
    if (isDate(d.from) && isDate(d.to)) {
      const n = diffDays(d.from, d.to);
      if (n < 0) ctx.addIssue({ code: "custom", path: ["to"], message: "Phải từ ngày bắt đầu trở đi" });
      else if (n >= MAX_DAYS) ctx.addIssue({ code: "custom", path: ["to"], message: `Mỗi lần xếp tối đa ${MAX_DAYS} ngày` });
    }
    if (d.mode === "WORK" && d.end <= d.start) ctx.addIssue({ code: "custom", path: ["end"], message: "Phải sau giờ bắt đầu" });
  });
export type DayInput = z.input<typeof daySchema>;

const fail = (error: string, field?: string): SaveDayResult =>
  field ? { ok: false, error: FORM_ERROR, fieldErrors: { [field]: error } } : { ok: false, error };

export async function saveDays(input: DayInput): Promise<SaveDayResult> {
  const actor = await getCurrentUser();
  const parsed = daySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;

  const [target, rules] = await Promise.all([
    prisma.user.findUnique({
      where: { id: d.userId },
      select: { id: true, fullName: true, role: true, position: true, homeBranchId: true, isSystemAdmin: true, isActive: true, createdAt: true },
    }),
    getWorkRules(),
  ]);
  if (!target?.homeBranchId || !target.isActive) return fail("Không tìm thấy nhân viên, hoặc tài khoản đã khóa.");
  if (!canManage(actor, target)) return fail(actor.id === target.id ? "Bạn không tự xếp lịch cho mình được, hãy nhờ Admin." : "Bạn không có quyền xếp lịch cho người này.");
  const home = target.homeBranchId;
  const since = vnDate(target.createdAt);
  if (d.from < since) return fail(`${target.fullName} có trong hệ thống từ ${dayMonth(since)}`, "from");

  const canTransfer = canTransferStaff(actor);
  if (d.mode === "WORK" && d.branchId !== home) {
    if (!canTransfer) return fail("Chỉ Admin được điều động sang chi nhánh khác.");
    const branch = await prisma.branch.findUnique({ where: { id: d.branchId }, select: { isActive: true } });
    if (!branch?.isActive) return fail("Chọn chi nhánh đang hoạt động", "branchId");
  }

  const dates = dateRange(d.from, d.to);
  const range = { gte: toDb(d.from), lte: toDb(d.to) };
  if (!d.confirmed) {
    const over = d.mode === "OFF" && (await overQuota(prisma, target.id, d.type, dates, rules));
    if (over) return fail(over);
    const warnings = await warningsFor(target.id, home, target.position === "MAIN_BARBER", dates, d, rules);
    if (warnings.length) return { ok: false, error: null, warnings };
  }

  const error = await prisma.$transaction(async (tx) => {
    // Khóa dòng nhân viên để hai người cùng ghi không vượt số ngày nghỉ
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${target.id} FOR UPDATE`;
    if (!canTransfer) {
      const moved = await tx.workShift.findFirst({ where: { userId: target.id, workDate: range, branchId: { not: home } }, select: { workDate: true } });
      if (moved) return `${longDay(fromDb(moved.workDate))} đang được Admin điều động sang chi nhánh khác. Liên hệ Admin để đổi.`;
    }
    if (d.mode === "OFF") {
      const over = await overQuota(tx, target.id, d.type, dates, rules);
      if (over) return over;
    }

    await tx.dayOff.deleteMany({ where: { userId: target.id, offDate: range } });
    await tx.workShift.deleteMany({ where: { userId: target.id, workDate: range } });
    if (d.mode === "OFF") {
      await tx.dayOff.createMany({ data: dates.map((x) => ({ userId: target.id, offDate: toDb(x), type: d.type, note: d.note, createdById: actor.id })) });
    } else if (d.branchId !== home || d.start !== rules.workStart || d.end !== rules.workEnd || d.note) {
      await tx.workShift.createMany({
        data: dates.map((x) => ({
          userId: target.id,
          branchId: d.branchId,
          type: d.branchId === home ? ("REGULAR" as const) : ("TRANSFER" as const),
          workDate: toDb(x),
          startAt: vnDateTime(x, d.start),
          endAt: vnDateTime(x, d.end),
          note: d.note,
          createdById: actor.id,
        })),
      });
    }
    return null;
  });
  if (error) return fail(error);

  revalidatePath("/shifts");
  const when = dates.length === 1 ? longDay(d.from) : `${dayMonth(d.from)} đến ${dayMonth(d.to)}`;
  const what = d.mode === "OFF" ? DAY_OFF[d.type].label.toLowerCase() : d.branchId === home ? "đi làm" : "điều động";
  return { ok: true, message: `Đã lưu ${target.fullName}: ${what}, ${when}.` };
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// Hết ngày nghỉ tháng / phép năm thì không cho ghi thêm loại đó
async function overQuota(tx: Tx, userId: string, type: DayOffType, dates: string[], rules: WorkRules) {
  if (type !== "MONTHLY" && type !== "ANNUAL") return null;
  const periodOf = type === "MONTHLY" ? monthOf : (x: string) => x.slice(0, 4);
  const limit = type === "MONTHLY" ? rules.monthlyOffDays : rules.annualLeaveDays;
  for (const period of new Set(dates.map(periodOf))) {
    const b = type === "MONTHLY" ? monthBounds(period) : { from: `${period}-01-01`, to: `${period}-12-31` };
    const adding = dates.filter((x) => periodOf(x) === period).length;
    // Không đếm các ngày sắp bị ghi đè
    const used = await tx.dayOff.count({
      where: { userId, type, offDate: { gte: toDb(b.from), lte: toDb(b.to) }, NOT: { offDate: { gte: toDb(dates[0]), lte: toDb(dates[dates.length - 1]) } } },
    });
    if (used + adding <= limit) continue;
    const left = Math.max(0, limit - used);
    const name = type === "MONTHLY" ? `Tháng ${Number(period.slice(5))}` : `Năm ${period}`;
    return `${name} đã dùng ${used}/${limit} ngày ${DAY_OFF[type].label.toLowerCase()}, ${left ? `chỉ còn ${left} ngày` : "đã hết"}. Hãy chọn loại nghỉ khác cho ngày thêm.`;
  }
  return null;
}

// Các điều nên cân nhắc trước khi lưu (không cấm)
async function warningsFor(
  userId: string,
  home: string,
  isMain: boolean,
  dates: string[],
  d: { mode: "WORK"; branchId: string } | { mode: "OFF"; type: DayOffType },
  rules: WorkRules,
) {
  const leaving = d.mode === "OFF" || d.branchId !== home;
  if (!leaving) return [];
  const from = dates[0];
  const to = dates[dates.length - 1];
  const range = { gte: toDb(from), lte: toDb(to) };
  const today = vnDate();
  const out: string[] = [];

  const [staff, shifts, ownOff] = await Promise.all([
    prisma.user.findMany({
      where: { homeBranchId: home, isActive: true, role: { not: "ADMIN" }, id: { not: userId } },
      select: { id: true, position: true, daysOff: { where: { offDate: range }, select: { offDate: true } } },
    }),
    prisma.workShift.findMany({
      where: { workDate: range, userId: { not: userId }, user: { isActive: true } },
      select: { userId: true, branchId: true, workDate: true, user: { select: { position: true } } },
    }),
    prisma.dayOff.findMany({
      where: { userId, offDate: { gte: toDb(addDays(from, -31)), lte: toDb(addDays(to, 31)) } },
      select: { offDate: true },
    }),
  ]);
  const upcoming = dates.filter((x) => x >= today);
  const list = (days: string[]) => (days.length > 3 ? `${days.slice(0, 3).map(dayMonth).join(", ")}…` : days.map(dayMonth).join(", "));

  if (isMain) {
    const empty = upcoming.filter((x) => {
      const dayShifts = shifts.filter((s) => fromDb(s.workDate) === x);
      const stays = staff.some(
        (s) => s.position === "MAIN_BARBER" && !s.daysOff.some((o) => fromDb(o.offDate) === x) && (dayShifts.find((w) => w.userId === s.id)?.branchId ?? home) === home,
      );
      return !stays && !dayShifts.some((s) => s.branchId === home && s.user.position === "MAIN_BARBER");
    });
    if (empty.length) out.push(`Chi nhánh sẽ không còn thợ chính nào ngày ${list(empty)}.`);
  }
  const booked = await prisma.appointment.findMany({
    where: { wantedStaffId: userId, status: "BOOKED", date: range, ...(d.mode === "WORK" && { branchId: { not: d.branchId } }) },
    select: { date: true },
  });
  const bookedDays = upcoming.filter((x) => booked.some((b) => fromDb(b.date) === x));
  if (bookedDays.length) out.push(`Đã có khách hẹn đúng người này ngày ${list(bookedDays)}. Nhớ đổi thợ ở trang Lịch hẹn hoặc gọi lại cho khách.`);
  if (d.mode === "WORK") return out;

  const crowded = upcoming.filter((x) => staff.filter((s) => s.daysOff.some((o) => fromDb(o.offDate) === x)).length + 1 > rules.maxOffPerBranch);
  if (crowded.length) out.push(`Quá ${rules.maxOffPerBranch} người của chi nhánh nghỉ cùng ngày ${list(crowded)}.`);

  // Hai mục dưới không áp dụng cho nghỉ không báo
  if (d.type === "ABSENT") return out;
  const offs = new Set([...ownOff.map((o) => fromDb(o.offDate)), ...dates]);
  let run = dates.length;
  for (let x = addDays(from, -1); offs.has(x); x = addDays(x, -1)) run++;
  for (let x = addDays(to, 1); offs.has(x); x = addDays(x, 1)) run++;
  if (run > rules.maxOffInRow) out.push(`Nghỉ liền ${run} ngày, quy định tối đa ${rules.maxOffInRow} ngày.`);

  if (d.type === "UNPAID") return out;
  const weekend = upcoming.filter(isWeekend);
  if (rules.avoidWeekend && weekend.length) out.push(`Ngày ${list(weekend)} là cuối tuần, thường đông khách.`);
  if (upcoming.length && diffDays(today, upcoming[0]) < rules.noticeDays) out.push(`Báo trước chưa đủ ${rules.noticeDays} ngày.`);
  return out;
}

const count = (max: number) => z.number({ error: "Nhập số" }).int().min(1, "Ít nhất 1").max(max, `Tối đa ${max}`);
const rulesSchema = z
  .object({
    workStart: timeSchema,
    workEnd: timeSchema,
    monthlyOffDays: count(15),
    annualLeaveDays: count(60),
    maxOffInRow: count(31),
    noticeDays: z.number({ error: "Nhập số" }).int().min(0).max(30, "Tối đa 30"),
    maxOffPerBranch: count(50),
    avoidWeekend: z.boolean(),
  })
  .refine((r) => r.workEnd > r.workStart, { path: ["workEnd"], message: "Phải sau giờ bắt đầu" });
export type RulesInput = { [K in keyof z.input<typeof rulesSchema>]: z.input<typeof rulesSchema>[K] };

export async function saveWorkRules(input: RulesInput): Promise<ActionResult> {
  if (!canTransferStaff(await getCurrentUser())) return { ok: false, error: "Chỉ Admin được sửa quy định." };
  const parsed = rulesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  await prisma.workRule.upsert({ where: { id: 1 }, create: { id: 1, ...parsed.data }, update: parsed.data });
  revalidatePath("/shifts");
  return { ok: true, message: "Đã lưu quy định giờ làm và ngày nghỉ." };
}
