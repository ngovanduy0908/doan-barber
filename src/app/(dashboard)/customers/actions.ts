"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { billCode } from "@/lib/billing";
import { customerScope } from "@/lib/customer-scope";
import { fromDb } from "@/lib/dates";
import { CUSTOMER_VIEW_ROLES } from "@/lib/permissions";
import { normalizePhone } from "@/lib/phone";
import { plainText } from "@/lib/text";
import { fieldErrorsOf, FORM_ERROR, type ActionResult } from "@/lib/validation";

const customerSchema = z.object({
  fullName: z.string().trim().min(2, "Nhập tên khách (ít nhất 2 ký tự)").max(80, "Tên quá dài"),
  phone: z.string().transform((s, ctx) => {
    const phone = normalizePhone(s);
    if (!phone) ctx.addIssue({ code: "custom", message: "Số điện thoại chưa đúng" });
    return phone ?? "";
  }),
  note: z.string().trim().max(300, "Ghi chú quá dài").transform((s) => s || null),
});

export async function saveCustomer(id: string | null, input: z.input<typeof customerSchema>): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!CUSTOMER_VIEW_ROLES.includes(user.role)) return { ok: false, error: "Bạn không có quyền sửa khách hàng." };
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const data = { ...parsed.data, searchName: plainText(parsed.data.fullName) };

  if (id && !(await prisma.customer.findFirst({ where: { id, ...customerScope(user) }, select: { id: true } }))) return { ok: false, error: "Không tìm thấy khách hàng." };
  const same = await prisma.customer.findUnique({ where: { phone: data.phone }, select: { id: true } });
  if (same && same.id !== id) return { ok: false, error: FORM_ERROR, fieldErrors: { phone: "Số này đã có khách khác dùng" } };

  if (id) await prisma.customer.update({ where: { id }, data });
  else await prisma.customer.create({ data: { ...data, branchId: user.homeBranchId } });
  revalidatePath("/customers");
  return { ok: true, message: id ? `Đã lưu ${data.fullName}.` : `Đã thêm khách ${data.fullName}.` };
}

export type Visit = { id: string; code: string; date: string; branch: string; work: string; total: number };

export async function getVisits(customerId: string): Promise<Visit[]> {
  const user = await getCurrentUser();
  if (!CUSTOMER_VIEW_ROLES.includes(user.role)) return [];
  const bills = await prisma.bill.findMany({
    where: { customerId, status: "PAID", customer: customerScope(user) },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { branch: { select: { name: true } }, lines: { orderBy: { sort: "asc" }, select: { name: true, staff: { orderBy: { ratePercent: "desc" }, select: { user: { select: { fullName: true } } } } } } },
  });
  return bills.map((b) => ({
    id: b.id,
    code: billCode(fromDb(b.businessDate), b.number),
    date: fromDb(b.businessDate),
    branch: b.branch.name,
    work: b.lines.map((l) => [l.name, l.staff[0]?.user.fullName].filter(Boolean).join(" – ")).join(", "),
    total: b.total,
  }));
}
