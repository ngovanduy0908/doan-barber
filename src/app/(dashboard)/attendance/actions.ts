"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { attendanceTarget, earlyBy, lateBy, syncLate } from "@/lib/attendance";
import { isDate, monthOf, toDb, vnDate, vnDateTime, vnTime } from "@/lib/dates";
import { metersBetween } from "@/lib/geo";
import { SHIFT_VIEW_ROLES } from "@/lib/permissions";
import { getPlanOf } from "@/lib/pos-access";
import { shortBranch } from "@/lib/schedule";
import { getWorkRules } from "@/lib/work-rules";
import { FORM_ERROR, type ActionResult } from "@/lib/validation";

const refresh = () => ["/", "/me", "/attendance", "/shifts", "/payroll"].forEach((p) => revalidatePath(p));
const no = (error: string): ActionResult => ({ ok: false, error });
const distance = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km`);

const MAX_BLUR = 200; // sai số lớn hơn thì khoảng cách không còn ý nghĩa, trừ khi chi nhánh để bán kính rộng hơn
const spot = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0) });
export type Spot = z.input<typeof spot>;

/** Tự bấm vào ca, ra ca. Giờ lấy theo máy chủ; tọa độ chỉ dùng để tính khoảng cách rồi bỏ */
export async function clock(kind: "IN" | "OUT", where: Spot): Promise<ActionResult> {
  const user = await getCurrentUser();
  const at = spot.safeParse(where);
  if (!at.success || (kind !== "IN" && kind !== "OUT")) return no("Không đọc được vị trí. Hãy thử lại.");
  if (user.role === "ADMIN") return no("Tài khoản Admin không cần chấm công.");

  const now = new Date();
  const date = vnDate(now);
  const [plan, rules] = await Promise.all([getPlanOf(user.id, date), getWorkRules()]);
  if (plan?.kind !== "WORK") return no("Hôm nay bạn nghỉ theo lịch. Nếu bạn vẫn đi làm, nhờ quản lý sửa lịch rồi chấm công.");
  const branch = await prisma.branch.findUniqueOrThrow({ where: { id: plan.branchId }, select: { name: true, latitude: true, longitude: true, checkInRadius: true } });
  const name = shortBranch(branch.name);
  if (branch.latitude === null || branch.longitude === null) return no(`${name} chưa ghim vị trí trên bản đồ. Nhờ Admin ghim ở trang Chi nhánh.`);
  const maxBlur = Math.max(MAX_BLUR, branch.checkInRadius);
  if (at.data.accuracy > maxBlur)
    return no(`Thiết bị chỉ đoán được vị trí với sai số ${distance(Math.round(at.data.accuracy))}, cần dưới ${maxBlur} m. Dùng điện thoại, bật vị trí chính xác (GPS), ra gần cửa rồi thử lại.`);
  const meters = metersBetween(at.data, { lat: branch.latitude, lng: branch.longitude });
  if (meters > branch.checkInRadius) return no(`Bạn đang cách ${name} khoảng ${distance(meters)}. Phải đứng trong ${branch.checkInRadius} m mới chấm công được.`);

  const day = { userId_date: { userId: user.id, date: toDb(date) } };
  const result = await prisma.$transaction(async (tx): Promise<ActionResult> => {
    // Bấm hai lần liền cũng chỉ ghi một lần
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
    const row = await tx.attendance.findUnique({ where: day });
    if (kind === "OUT") {
      if (!row) return no("Bạn chưa vào ca hôm nay.");
      await tx.attendance.update({ where: day, data: { outAt: now, outMeters: meters, earlyMinutes: earlyBy(now, plan.end, rules.lateGrace) } });
      return { ok: true, message: `Đã ra ca lúc ${vnTime(now)}.` };
    }
    if (row) return no(`Bạn đã vào ca lúc ${vnTime(row.inAt)}.`);
    if (vnTime(now) >= plan.end) return no("Đã hết giờ ca hôm nay. Nhờ quản lý chấm bù.");
    const minutes = lateBy(now, plan.start, rules.lateGrace);
    await tx.attendance.create({ data: { userId: user.id, date: toDb(date), branchId: plan.branchId, inAt: now, inMeters: meters, lateMinutes: minutes } });
    if (minutes && !(await tx.payrollLock.findUnique({ where: { month: monthOf(date) } }))) await syncLate(tx, { userId: user.id, date, minutes, at: now, actorId: user.id });
    return { ok: true, message: minutes ? `Đã vào ca lúc ${vnTime(now)}, trễ ${minutes} phút.` : `Đã vào ca lúc ${vnTime(now)}. Chúc bạn một ngày đông khách!` };
  });
  if (result.ok) refresh();
  return result;
}

const editSchema = z
  .object({
    userId: z.string(),
    date: z.string().refine(isDate),
    start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ vào"),
    end: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "Nhập giờ ra"),
    note: z.string().trim().min(3, "Ghi lý do sửa").max(120, "Tối đa 120 ký tự"),
  })
  .refine((d) => !d.end || d.end > d.start, { path: ["end"], message: "Phải sau giờ vào" });
export type EditInput = z.input<typeof editSchema>;

/** Quản lý chấm bù hoặc sửa giờ. Giờ cũ được ghi lại trong lý do */
export async function editAttendance(input: EditInput): Promise<ActionResult> {
  const actor = await getCurrentUser();
  if (!SHIFT_VIEW_ROLES.includes(actor.role)) return no("Bạn không có quyền sửa chấm công.");
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const d = parsed.data;
  const now = new Date();
  const inAt = vnDateTime(d.date, d.start);
  const outAt = d.end ? vnDateTime(d.date, d.end) : null;
  if (inAt > now) return { ok: false, error: FORM_ERROR, fieldErrors: { start: "Giờ này chưa tới" } };
  if (outAt && outAt > now) return { ok: false, error: FORM_ERROR, fieldErrors: { end: "Giờ này chưa tới" } };

  const access = await attendanceTarget(actor, d.userId, d.date);
  if ("error" in access) return no(access.error!);
  const { target, plan } = access;
  if (plan?.kind !== "WORK") return no(`${target.fullName} nghỉ ngày này. Sửa lịch ở trang Ca làm trước.`);
  const rules = await getWorkRules();

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${d.userId} FOR UPDATE`;
    const day = { userId_date: { userId: d.userId, date: toDb(d.date) } };
    const old = await tx.attendance.findUnique({ where: day });
    // Ô nào không đổi thì giữ nguyên giờ thật (có cả giây) và khoảng cách
    const sameIn = !!old && vnTime(old.inAt) === d.start;
    const sameOut = !!old && (old.outAt ? vnTime(old.outAt) : "") === d.end;
    const minutes = sameIn ? old.lateMinutes : lateBy(inAt, plan.start, rules.lateGrace);
    const data = {
      ...(!sameIn && { inAt, inMeters: null }),
      ...(!sameOut && { outAt, outMeters: null, earlyMinutes: outAt ? earlyBy(outAt, plan.end, rules.lateGrace) : 0 }),
      lateMinutes: minutes,
      editedById: actor.id,
      editNote: old && !(sameIn && sameOut) ? `${d.note} (trước đó ${vnTime(old.inAt)}–${old.outAt ? vnTime(old.outAt) : "chưa ra"})` : d.note,
    };
    await tx.attendance.upsert({ where: day, create: { userId: d.userId, date: toDb(d.date), branchId: plan.branchId, inAt, ...data }, update: data });
    // Chỉ sửa giờ ra thì không đụng tới việc đã bỏ qua hay đã ghi đi muộn
    if (!sameIn) await syncLate(tx, { userId: d.userId, date: d.date, minutes, at: inAt, actorId: actor.id });
  });
  refresh();
  return { ok: true, message: `Đã lưu chấm công của ${target.fullName}.` };
}
