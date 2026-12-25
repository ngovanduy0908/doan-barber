"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isDate, monthBounds, monthOf, toDb, vnDate } from "@/lib/dates";
import { ENTRY_LABEL, isMonth, monthLabel } from "@/lib/payroll";
import { fieldErrorsOf, FORM_ERROR, type ActionResult } from "@/lib/validation";
import { PayEntryType } from "@/generated/prisma/enums";
import { computePayroll } from "./data";

const MONEY_MAX = 500_000_000;
const DENIED = { ok: false, error: "Chỉ Admin được dùng bảng lương." } as const;
const admin = async () => {
  const user = await getCurrentUser();
  return user.role === "ADMIN" ? user : null;
};
const isLocked = async (month: string) => !!(await prisma.payrollLock.findUnique({ where: { month }, select: { month: true } }));
const lockedError = (month: string) => ({ ok: false, error: `${monthLabel(month)} đã chốt lương. Mở chốt trước rồi mới sửa được.` }) as const;
const day = z.string().refine((d) => d === "" || isDate(d), "Ngày chưa đúng");
const isStaff = async (userId: string) => !!(await prisma.user.findFirst({ where: { id: userId, role: { not: "ADMIN" } }, select: { id: true } }));

const paySchema = z
  .object({ baseSalary: z.number().int().min(0).max(MONEY_MAX, "Số tiền quá lớn").nullable(), startDate: day, endDate: day })
  .refine((d) => !d.startDate || !d.endDate || d.endDate >= d.startDate, { path: ["endDate"], message: "Phải sau ngày vào làm" });
export type PayInput = z.input<typeof paySchema>;

export async function savePay(userId: string, input: PayInput): Promise<ActionResult> {
  if (!(await admin())) return DENIED;
  const parsed = paySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  if (!(await isStaff(userId))) return { ok: false, error: "Không tìm thấy nhân viên." };
  const { baseSalary, startDate, endDate } = parsed.data;
  const data = { baseSalary, startDate: startDate ? toDb(startDate) : null, endDate: endDate ? toDb(endDate) : null };
  await prisma.staffPay.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  revalidatePath("/payroll");
  return { ok: true, message: "Đã lưu lương cứng." };
}

const entrySchema = z
  .object({ type: z.enum(PayEntryType), date: z.string().refine(isDate, "Chọn ngày"), amount: z.number().int().min(0).max(MONEY_MAX, "Số tiền quá lớn"), note: z.string().trim().max(120, "Quá dài") })
  .superRefine((d, ctx) => {
    if (d.type === "LATE") return;
    if (d.amount <= 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "Nhập số tiền" });
    if (d.type !== "ADVANCE" && !d.note) ctx.addIssue({ code: "custom", path: ["note"], message: "Ghi lý do" });
  });
export type EntryInput = z.input<typeof entrySchema>;

export async function addEntry(userId: string, input: EntryInput): Promise<ActionResult> {
  const user = await admin();
  if (!user) return DENIED;
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const month = monthOf(d.date);
  if (d.date > vnDate()) return { ok: false, error: FORM_ERROR, fieldErrors: { date: "Ngày chưa tới" } };
  if (await isLocked(month)) return lockedError(month);
  if (!(await isStaff(userId))) return { ok: false, error: "Không tìm thấy nhân viên." };
  if (d.type === "LATE" && (await prisma.payEntry.findFirst({ where: { userId, type: "LATE", date: toDb(d.date) }, select: { id: true } }))) {
    return { ok: false, error: FORM_ERROR, fieldErrors: { date: "Ngày này đã ghi đi muộn" } };
  }
  await prisma.payEntry.create({ data: { userId, type: d.type, date: toDb(d.date), amount: d.type === "LATE" ? 0 : d.amount, note: d.note || null, createdById: user.id } });
  revalidatePath("/payroll");
  return { ok: true, message: `Đã ghi ${ENTRY_LABEL[d.type].toLowerCase()}.` };
}

export async function removeEntry(id: string): Promise<ActionResult> {
  if (!(await admin())) return DENIED;
  const entry = await prisma.payEntry.findUnique({ where: { id }, select: { date: true, type: true } });
  if (!entry) return { ok: false, error: "Khoản này đã được xóa trước đó." };
  const month = entry.date.toISOString().slice(0, 7);
  if (await isLocked(month)) return lockedError(month);
  await prisma.payEntry.delete({ where: { id } });
  revalidatePath("/payroll");
  return { ok: true, message: `Đã xóa khoản ${ENTRY_LABEL[entry.type].toLowerCase()}.` };
}

const rulesSchema = z.object({
  afterHoursFrom: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ"),
  afterHoursPercent: z.number({ error: "Nhập %" }).int().min(0).max(100, "Tối đa 100"),
  bonuses: z.array(z.object({ branchId: z.string(), amount: z.number().int().min(0).max(MONEY_MAX, "Số tiền quá lớn") })).max(500),
});
export type RulesInput = z.input<typeof rulesSchema>;

export async function savePayRules(input: RulesInput): Promise<ActionResult> {
  if (!(await admin())) return DENIED;
  const parsed = rulesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const { bonuses, ...rule } = parsed.data;
  await prisma.$transaction([
    prisma.shopSetting.upsert({ where: { id: 1 }, create: { id: 1, ...rule }, update: rule }),
    ...bonuses.map((b) => prisma.branch.updateMany({ where: { id: b.branchId }, data: { attendanceBonus: b.amount } })),
  ]);
  revalidatePath("/payroll");
  return { ok: true, message: "Đã lưu mức lương thưởng." };
}

export async function lockPayroll(month: string, expectedTotal: number): Promise<ActionResult> {
  const user = await admin();
  if (!user) return DENIED;
  if (!isMonth(month)) return { ok: false, error: "Tháng chưa đúng." };
  if (month >= monthOf(vnDate())) return { ok: false, error: `${monthLabel(month)} chưa hết nên chưa chốt được.` };
  if (await isLocked(month)) return { ok: false, error: `${monthLabel(month)} đã chốt trước đó.` };
  const { from, to } = monthBounds(month);
  const waiting = await prisma.bill.count({ where: { overtime: "PENDING", status: "PAID", businessDate: { gte: toDb(from), lte: toDb(to) } } });
  if (waiting) return { ok: false, error: `Còn ${waiting} phiếu ngoài giờ chờ duyệt. Vào Duyệt ngoài giờ xử lý xong rồi chốt, kẻo thợ bị thiếu tiền.` };
  const slips = await computePayroll(month);
  if (!slips.length) return { ok: false, error: "Tháng này không có ai để tính lương." };
  const missing = slips.filter((s) => s.baseSalary === null);
  if (missing.length) return { ok: false, error: `Chưa nhập lương cứng cho ${missing.map((s) => s.name).join(", ")}. Người chỉ hưởng hoa hồng thì nhập 0.` };
  if (slips.reduce((n, s) => n + s.net, 0) !== expectedTotal) {
    revalidatePath("/payroll");
    return { ok: false, error: "Số liệu vừa thay đổi. Xem lại rồi chốt." };
  }
  try {
    await prisma.payrollLock.create({ data: { month, lockedById: user.id, slips: { create: slips.map((s, order) => ({ userId: s.userId, net: s.net, data: { ...s, order } })) } } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: false, error: `${monthLabel(month)} đã chốt trước đó.` };
    throw e;
  }
  revalidatePath("/payroll");
  return { ok: true, message: `Đã chốt lương ${monthLabel(month).toLowerCase()} cho ${slips.length} người.` };
}

export async function unlockPayroll(month: string): Promise<ActionResult> {
  if (!(await admin())) return DENIED;
  const { count } = await prisma.payrollLock.deleteMany({ where: { month } });
  revalidatePath("/payroll");
  return count ? { ok: true, message: `Đã mở chốt ${monthLabel(month).toLowerCase()}. Lương được tính lại theo số liệu hiện tại.` } : { ok: false, error: "Tháng này chưa chốt." };
}
