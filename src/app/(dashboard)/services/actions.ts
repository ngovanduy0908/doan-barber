"use server";

// Thêm, sửa, ngưng / mở lại, xóa dịch vụ. Chỉ Admin, kiểm tra lại quyền ở mỗi thao tác.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { cleanBranchPrices } from "@/lib/branch-prices";
import { canEditCatalog } from "@/lib/permissions";
import { branchPricesSchema, fieldErrorsOf, FORM_ERROR, percentSchema, priceSchema, type ActionResult } from "@/lib/validation";
import { Position, ServiceCategory } from "@/generated/prisma/enums";

const serviceSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên dịch vụ (ít nhất 2 ký tự)").max(80, "Tên quá dài"),
  category: z.enum(ServiceCategory, "Chọn nhóm"),
  price: priceSchema,
  isPriceFrom: z.boolean(),
  durationMinutes: z.number({ error: "Nhập số phút" }).int().min(5, "Ít nhất 5 phút").max(600, "Tối đa 600 phút"),
  commissions: z
    .array(z.object({ position: z.enum(Position), ratePercent: percentSchema }))
    .refine((c) => new Set(c.map((x) => x.position)).size === c.length, "Chức danh bị trùng")
    .refine((c) => c.reduce((n, x) => n + x.ratePercent, 0) <= 100, "Tổng hoa hồng không được quá 100%"),
  branchPrices: branchPricesSchema,
  levelExtras: z
    .array(z.object({ level: z.number().int().min(2).max(5), amount: z.number().int().min(0).max(10_000_000, "Tối đa 10.000.000đ") }))
    .refine((e) => new Set(e.map((x) => x.level)).size === e.length, "Bậc bị trùng")
    .transform((e) => e.sort((a, b) => a.level - b.level))
    .refine((e) => e.every((x, i) => i === 0 || x.amount >= e[i - 1].amount), "Bậc cao hơn không được cộng ít hơn bậc thấp"),
});
export type ServiceInput = z.input<typeof serviceSchema>;

const DENIED: ActionResult = { ok: false, error: "Chỉ Admin được thay đổi dịch vụ và giá." };
const NOT_FOUND: ActionResult = { ok: false, error: "Không tìm thấy dịch vụ." };

export async function saveService(id: string | null, input: ServiceInput): Promise<ActionResult> {
  if (!(await isEditor())) return DENIED;
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const { commissions, branchPrices, levelExtras, ...data } = parsed.data;

  const same = await prisma.service.findFirst({
    where: { name: { equals: data.name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) },
    select: { id: true },
  });
  if (same) return { ok: false, error: FORM_ERROR, fieldErrors: { name: "Đã có dịch vụ trùng tên này" } };

  const rates = commissions.filter((c) => c.ratePercent > 0);
  const extras = levelExtras.filter((e) => e.amount > 0);
  const prices = await cleanBranchPrices(branchPrices, data.price);

  if (id) {
    if (!(await prisma.service.findUnique({ where: { id }, select: { id: true } }))) return NOT_FOUND;
    await prisma.service.update({
      where: { id },
      data: { ...data, commissions: { deleteMany: {}, create: rates }, branchPrices: { deleteMany: {}, create: prices }, levelExtras: { deleteMany: {}, create: extras } },
    });
  } else {
    await prisma.service.create({ data: { ...data, commissions: { create: rates }, branchPrices: { create: prices }, levelExtras: { create: extras } } });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? `Đã lưu ${data.name}.` : `Đã thêm dịch vụ ${data.name}.` };
}

export async function setServiceActive(id: string, isActive: boolean): Promise<ActionResult> {
  if (!(await isEditor())) return DENIED;
  const [service] = await prisma.service.updateManyAndReturn({ where: { id }, data: { isActive }, select: { name: true } });
  if (!service) return NOT_FOUND;
  revalidatePath("/", "layout");
  return { ok: true, message: isActive ? `Đã mở lại ${service.name}.` : `Đã ngưng ${service.name}.` };
}

export async function deleteService(id: string): Promise<ActionResult> {
  if (!(await isEditor())) return DENIED;
  const service = await prisma.service.findUnique({ where: { id }, select: { name: true, _count: { select: { billLines: true } } } });
  if (!service) return NOT_FOUND;
  if (service._count.billLines > 0) return { ok: false, error: `${service.name} đã có trong phiếu tính tiền nên không xóa được. Hãy dùng “Tạm ngưng” thay thế.` };
  await prisma.service.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true, message: `Đã xóa ${service.name}.` };
}

async function isEditor() {
  return canEditCatalog(await getCurrentUser());
}
