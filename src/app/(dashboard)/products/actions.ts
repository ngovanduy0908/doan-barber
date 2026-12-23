"use server";

// Sản phẩm: Admin thêm / sửa / ngưng / xóa. Kho: Admin mọi chi nhánh, Quản lý chi nhánh mình.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { cleanBranchPrices } from "@/lib/branch-prices";
import { ALL_BRANCHES } from "@/lib/catalog";
import { canEditCatalog, canUseBranch, CATALOG_VIEW_ROLES } from "@/lib/permissions";
import { branchPricesSchema, fieldErrorsOf, FORM_ERROR, percentSchema, priceSchema, type ActionResult } from "@/lib/validation";
import { ProductCategory } from "@/generated/prisma/enums";
import type { StockHistoryRow } from "./types";

const productSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên sản phẩm (ít nhất 2 ký tự)").max(80, "Tên quá dài"),
  category: z.enum(ProductCategory, "Chọn nhóm"),
  brand: z.string().trim().max(60, "Tên hãng quá dài").transform((s) => s || null),
  price: priceSchema,
  costPrice: priceSchema.nullable(),
  commissionPercent: percentSchema,
  lowStockAt: z.number({ error: "Nhập số lượng" }).int().min(0, "Từ 0 trở lên").max(9_999, "Quá lớn"),
  branchPrices: branchPricesSchema,
});
export type ProductInput = z.input<typeof productSchema>;

const DENIED: ActionResult = { ok: false, error: "Chỉ Admin được thay đổi sản phẩm và giá." };
const NOT_FOUND: ActionResult = { ok: false, error: "Không tìm thấy sản phẩm." };

export async function saveProduct(id: string | null, input: ProductInput): Promise<ActionResult> {
  if (!(await isEditor())) return DENIED;
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const { branchPrices, ...data } = parsed.data;

  const same = await prisma.product.findFirst({
    where: { name: { equals: data.name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) },
    select: { id: true },
  });
  if (same) return { ok: false, error: FORM_ERROR, fieldErrors: { name: "Đã có sản phẩm trùng tên này" } };

  const prices = await cleanBranchPrices(branchPrices, data.price);
  if (id) {
    if (!(await prisma.product.findUnique({ where: { id }, select: { id: true } }))) return NOT_FOUND;
    await prisma.product.update({ where: { id }, data: { ...data, branchPrices: { deleteMany: {}, create: prices } } });
  } else {
    await prisma.product.create({ data: { ...data, branchPrices: { create: prices } } });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? `Đã lưu ${data.name}.` : `Đã thêm ${data.name}. Bấm “Nhập hàng” để ghi số lượng đang có.` };
}

export async function setProductActive(id: string, isActive: boolean): Promise<ActionResult> {
  if (!(await isEditor())) return DENIED;
  const [product] = await prisma.product.updateManyAndReturn({ where: { id }, data: { isActive }, select: { name: true } });
  if (!product) return NOT_FOUND;
  revalidatePath("/", "layout");
  return { ok: true, message: isActive ? `Đã bán lại ${product.name}.` : `Đã ngưng bán ${product.name}.` };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  if (!(await isEditor())) return DENIED;
  const product = await prisma.product.findUnique({ where: { id }, select: { name: true, _count: { select: { movements: true } } } });
  if (!product) return NOT_FOUND;
  if (product._count.movements > 0) return { ok: false, error: `${product.name} đã có lịch sử kho nên không xóa được. Hãy dùng “Ngưng bán” thay thế.` };
  await prisma.product.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true, message: `Đã xóa ${product.name}.` };
}

// ───────────────────────── Kho ─────────────────────────

const stockSchema = z
  .object({
    productId: z.string(),
    branchId: z.string().min(1, "Chọn chi nhánh"),
    type: z.enum(["RECEIVE", "COUNT"]),
    quantity: z.number({ error: "Nhập số lượng" }).int().min(0, "Từ 0 trở lên").max(100_000, "Quá lớn"),
    note: z.string().trim().max(200, "Ghi chú quá dài").transform((s) => s || null),
  })
  .refine((d) => d.type === "COUNT" || d.quantity > 0, { path: ["quantity"], message: "Nhập ít nhất 1" })
  .refine((d) => d.type === "RECEIVE" || d.branchId !== ALL_BRANCHES, { path: ["branchId"], message: "Kiểm kho từng chi nhánh một" });
export type StockInput = z.input<typeof stockSchema>;

export async function changeStock(input: StockInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = stockSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const { productId, branchId, type, quantity, note } = parsed.data;
  const all = branchId === ALL_BRANCHES;
  if (all ? user.role !== "ADMIN" : !canUseBranch(user, branchId)) return { ok: false, error: "Bạn chỉ được sửa kho của chi nhánh mình." };

  const [product, branches] = await Promise.all([
    prisma.product.findUnique({ where: { id: productId }, select: { name: true } }),
    prisma.branch.findMany({ where: all ? { isActive: true } : { id: branchId }, orderBy: { id: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!product) return NOT_FOUND;
  if (!branches.length) return { ok: false, error: "Không tìm thấy chi nhánh." };

  // Chung một giao dịch: nhập cho nhiều chi nhánh thì hoặc được hết, hoặc không chi nhánh nào
  const balance = await prisma.$transaction(async (tx) => {
    let next = 0;
    for (const { id: branchId } of branches) {
      const key = { productId_branchId: { productId, branchId } };
      await tx.productStock.upsert({ where: key, create: { productId, branchId }, update: {} });
      // Khóa dòng tồn kho để hai người nhập cùng lúc không đè số của nhau
      const [row] = await tx.$queryRaw<{ quantity: number }[]>`
        SELECT "quantity" FROM "ProductStock" WHERE "productId" = ${productId} AND "branchId" = ${branchId} FOR UPDATE`;
      next = type === "RECEIVE" ? row.quantity + quantity : quantity;
      await tx.productStock.update({ where: key, data: { quantity: next } });
      await tx.stockMovement.create({ data: { productId, branchId, type, change: next - row.quantity, balance: next, note, createdById: user.id } });
    }
    return next;
  });
  revalidatePath("/products");
  return {
    ok: true,
    message: all ? `Đã nhập ${product.name}: mỗi chi nhánh ${quantity} cái, tổng ${quantity * branches.length} cái.` : `${product.name} tại ${branches[0].name} còn ${balance} cái.`,
  };
}

export async function getStockHistory(productId: string): Promise<StockHistoryRow[]> {
  const user = await getCurrentUser();
  if (!CATALOG_VIEW_ROLES.includes(user.role)) return [];
  const rows = await prisma.stockMovement.findMany({
    where: { productId, ...(user.role === "ADMIN" ? {} : { branchId: user.homeBranchId ?? "__none__" }) },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { branch: { select: { name: true } }, createdBy: { select: { fullName: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    change: r.change,
    balance: r.balance,
    note: r.note,
    branchName: r.branch.name,
    byName: r.createdBy?.fullName ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

async function isEditor() {
  return canEditCatalog(await getCurrentUser());
}
