"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { addDays, dateRange, dayMonth, diffDays, fromDb, isDate, longDay, toDb, vnDate } from "@/lib/dates";
import { movedAway, overQuota, warningsFor, writeOff } from "@/lib/day-off";
import { canManage, canTransferStaff } from "@/lib/permissions";
import { getWorkRules } from "@/lib/work-rules";
import { fieldErrorsOf, FORM_ERROR, type ActionResult } from "@/lib/validation";
import type { SaveDayResult } from "../shifts/types";
import { REQUEST_TYPES } from "./types";

const MAX_DAYS = 31;
const MAX_AHEAD = 180;
const refresh = () => ["/", "/leave", "/shifts"].forEach((p) => revalidatePath(p));
const span = (from: string, to: string) => (from === to ? longDay(from) : `${dayMonth(from)} đến ${dayMonth(to)}`);

const schema = z
  .object({ type: z.enum(REQUEST_TYPES), from: z.string().refine(isDate, "Chọn ngày"), to: z.string().refine(isDate, "Chọn ngày"), reason: z.string().trim().max(200, "Quá dài") })
  .superRefine((d, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (d.type === "UNPAID" && !d.reason) issue("reason", "Ghi lý do");
    if (!isDate(d.from) || !isDate(d.to)) return;
    if (d.from < vnDate()) issue("from", "Ngày này đã qua");
    if (d.from > addDays(vnDate(), MAX_AHEAD)) issue("from", "Ngày này còn quá xa");
    if (d.to < d.from) issue("to", "Phải từ ngày bắt đầu trở đi");
    else if (diffDays(d.from, d.to) >= MAX_DAYS) issue("to", `Mỗi đơn tối đa ${MAX_DAYS} ngày`);
  });
export type LeaveInput = z.input<typeof schema>;

export async function sendRequest(input: LeaveInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (user.role === "ADMIN" || !user.homeBranchId) return { ok: false, error: "Tài khoản này không cần gửi đơn xin nghỉ." };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const range = { gte: toDb(d.from), lte: toDb(d.to) };
  const rules = await getWorkRules();

  const error = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
    const same = await tx.leaveRequest.findFirst({ where: { userId: user.id, status: "PENDING", fromDate: { lte: range.lte }, toDate: { gte: range.gte } }, select: { id: true } });
    if (same) return "Bạn đã có đơn đang chờ duyệt trùng ngày này. Rút đơn cũ rồi gửi lại.";
    const off = await tx.dayOff.findFirst({ where: { userId: user.id, offDate: range }, orderBy: { offDate: "asc" }, select: { offDate: true } });
    if (off) return `${longDay(fromDb(off.offDate))} bạn đã được nghỉ rồi.`;
    const over = await overQuota(tx, user.id, d.type, dateRange(d.from, d.to), rules);
    if (over) return over;
    await tx.leaveRequest.create({ data: { userId: user.id, type: d.type, fromDate: range.gte, toDate: range.lte, reason: d.reason || null } });
    return null;
  });
  if (error) return { ok: false, error };
  refresh();
  return { ok: true, message: `Đã gửi đơn xin nghỉ ${span(d.from, d.to)}. Chờ ${user.role === "MANAGER" ? "Admin" : "quản lý"} duyệt.` };
}

export async function withdrawRequest(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const { count } = await prisma.leaveRequest.updateMany({ where: { id, userId: user.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  refresh();
  return count ? { ok: true, message: "Đã rút đơn." } : { ok: false, error: "Đơn này đã được xử lý, không rút được nữa." };
}

export async function decideRequest(id: string, approve: boolean, reply: string, confirmed: boolean): Promise<SaveDayResult> {
  const actor = await getCurrentUser();
  const text = z.string().trim().max(200).safeParse(reply);
  if (!text.success) return { ok: false, error: FORM_ERROR, fieldErrors: { reply: "Tối đa 200 ký tự" } };
  const row = await prisma.leaveRequest.findUnique({
    where: { id },
    include: { user: { select: { id: true, fullName: true, role: true, position: true, homeBranchId: true, isSystemAdmin: true, isActive: true } } },
  });
  if (!row?.user.homeBranchId || !canManage(actor, row.user)) return { ok: false, error: "Không tìm thấy đơn này." };
  const home = row.user.homeBranchId;
  const decided = { decidedById: actor.id, decidedAt: new Date(), reply: text.data || null };
  const GONE = "Đơn này vừa được người khác xử lý hoặc đã rút.";
  const [from, to] = [fromDb(row.fromDate), fromDb(row.toDate)];

  if (!approve) {
    if (!text.data) return { ok: false, error: FORM_ERROR, fieldErrors: { reply: "Ghi lý do để người xin nghỉ biết" } };
    const { count } = await prisma.leaveRequest.updateMany({ where: { id, status: "PENDING" }, data: { status: "REJECTED", ...decided } });
    refresh();
    return count ? { ok: true, message: `Đã trả lời không duyệt cho ${row.user.fullName}.` } : { ok: false, error: GONE };
  }

  if (row.status !== "PENDING") return { ok: false, error: GONE };
  if (!row.user.isActive) return { ok: false, error: "Tài khoản này đã khóa." };
  const dates = dateRange(from, to);
  const rules = await getWorkRules();
  if (!confirmed) {
    const over = await overQuota(prisma, row.userId, row.type, dates, rules);
    if (over) return { ok: false, error: over };
    const warnings = await warningsFor(row.userId, home, row.user.position === "MAIN_BARBER", dates, { mode: "OFF", type: row.type }, rules);
    if (warnings.length) return { ok: false, error: null, warnings };
  }
  const error = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${row.userId} FOR UPDATE`;
    if (!(await tx.leaveRequest.findFirst({ where: { id, status: "PENDING" }, select: { id: true } }))) return GONE;
    const moved = !canTransferStaff(actor) && (await movedAway(tx, row.userId, home, dates));
    if (moved) return moved;
    const over = await writeOff(tx, { userId: row.userId, dates, type: row.type, note: row.reason, actorId: actor.id, rules });
    if (over) return over;
    const { count } = await tx.leaveRequest.updateMany({ where: { id, status: "PENDING" }, data: { status: "APPROVED", ...decided } });
    // Người xin rút đơn đúng lúc này: hủy cả phần vừa ghi
    if (!count) throw new Error("leave request changed");
    return null;
  });
  if (error) return { ok: false, error };
  refresh();
  return { ok: true, message: `Đã duyệt cho ${row.user.fullName} nghỉ ${span(from, to)}. Lịch làm đã cập nhật.` };
}
