"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { BANKS } from "@/lib/vietqr";
import { fieldErrorsOf, FORM_ERROR, type ActionResult } from "@/lib/validation";

const settingSchema = z
  .object({
    bankBin: z.string().nullable(),
    bankAccount: z.string().transform((s) => s.replace(/[\s.-]/g, "").toUpperCase()),
    bankAccountName: z.string().trim().max(80, "Tên quá dài").transform((s) => s.toUpperCase()),
    receiptWidth: z.union([z.literal(58), z.literal(80)]),
    receiptNote: z.string().trim().max(200, "Tối đa 200 ký tự"),
    billingBranchIds: z.array(z.string()).max(500),
  })
  .superRefine((d, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!d.bankBin && !d.bankAccount && !d.bankAccountName) return; // chưa dùng mã QR
    if (!BANKS.some((b) => String(b.bin) === d.bankBin)) issue("bankBin", "Chọn ngân hàng");
    if (!/^[A-Z0-9]{4,19}$/.test(d.bankAccount)) issue("bankAccount", "Số tài khoản gồm 4 đến 19 chữ số");
    if (d.bankAccountName.length < 2) issue("bankAccountName", "Nhập tên chủ tài khoản");
  });
export type SettingInput = z.input<typeof settingSchema>;

export async function saveSettings(input: SettingInput): Promise<ActionResult> {
  if ((await getCurrentUser()).role !== "ADMIN") return { ok: false, error: "Chỉ Admin được sửa cài đặt." };
  const parsed = settingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const { billingBranchIds, bankAccount, bankAccountName, ...rest } = parsed.data;
  const data = { ...rest, bankAccount: bankAccount || null, bankAccountName: bankAccountName || null };
  await prisma.$transaction([
    prisma.shopSetting.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data }),
    prisma.branch.updateMany({ where: { id: { in: billingBranchIds } }, data: { staffCanBill: true } }),
    prisma.branch.updateMany({ where: { id: { notIn: billingBranchIds } }, data: { staffCanBill: false } }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Đã lưu cài đặt." };
}
