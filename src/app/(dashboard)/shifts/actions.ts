"use server";

// Ghi ngày khác thường: nghỉ, đổi giờ, điều động. Quản lý chỉ xếp người chi nhánh mình.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { dateRange, dayMonth, diffDays, isDate, longDay, toDb, vnDate, vnDateTime } from "@/lib/dates";
import { movedAway, overQuota, warningsFor, writeOff } from "@/lib/day-off";
import { canManage, canTransferStaff, SHIFT_VIEW_ROLES } from "@/lib/permissions";
import { attendanceTarget } from "@/lib/attendance";
import { DAY_OFF } from "@/lib/schedule";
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
    const moved = !canTransfer && (await movedAway(tx, target.id, home, dates));
    if (moved) return moved;
    if (d.mode === "OFF") return writeOff(tx, { userId: target.id, dates, type: d.type, note: d.note, actorId: actor.id, rules });

    await tx.dayOff.deleteMany({ where: { userId: target.id, offDate: range } });
    const transfers = await tx.workShift.findMany({ where: { userId: target.id, workDate: range, branchId: { not: home } }, select: { workDate: true, branch: { select: { name: true } } } });
    await tx.workShift.deleteMany({ where: { userId: target.id, workDate: range } });
    // Về lại chi nhánh gốc thì ghi để báo thợ. Điều sang nơi khác thì đã có tin điều động mới
    if (d.branchId !== home) await tx.transferCancel.deleteMany({ where: { userId: target.id, workDate: range } });
    else if (transfers.length) {
      await tx.transferCancel.deleteMany({ where: { userId: target.id, workDate: { in: transfers.map((t) => t.workDate) } } });
      await tx.transferCancel.createMany({ data: transfers.map((t) => ({ userId: target.id, workDate: t.workDate, branchName: t.branch.name })) });
    }
    if (d.branchId !== home || d.start !== rules.workStart || d.end !== rules.workEnd || d.note) {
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

/** Ghi hoặc bỏ đi muộn. Quản lý ghi được cho người của mình và người được điều tới làm hôm đó */
export async function setLate(userId: string, date: string, late: boolean): Promise<ActionResult> {
  const actor = await getCurrentUser();
  if (!SHIFT_VIEW_ROLES.includes(actor.role)) return { ok: false, error: "Bạn không có quyền ghi đi muộn." };
  if (!isDate(date) || date > vnDate()) return { ok: false, error: "Ngày này chưa tới." };
  const access = await attendanceTarget(actor, userId, date);
  if ("error" in access) return { ok: false, error: access.error! };
  const { target, plan } = access;
  if (late && plan?.kind !== "WORK") return { ok: false, error: `${target.fullName} nghỉ ngày này.` };

  await prisma.$transaction(async (tx) => {
    // Bấm hai lần liền cũng chỉ ghi một dòng
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const mark = { userId, type: "LATE" as const, date: toDb(date) };
    if (!late) await tx.payEntry.deleteMany({ where: mark });
    else if (!(await tx.payEntry.findFirst({ where: mark, select: { id: true } }))) await tx.payEntry.create({ data: { ...mark, createdById: actor.id } });
  });
  for (const path of ["/", "/shifts", "/payroll", "/attendance"]) revalidatePath(path);
  return { ok: true, message: late ? `Đã ghi ${target.fullName} đi muộn ${dayMonth(date)}.` : `Đã bỏ đi muộn ${dayMonth(date)} của ${target.fullName}.` };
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
    lateGrace: z.number({ error: "Nhập số" }).int().min(0).max(120, "Tối đa 120"),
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
