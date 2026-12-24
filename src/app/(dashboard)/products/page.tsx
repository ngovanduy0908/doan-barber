import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { CATALOG_VIEW_ROLES, canEditCatalog } from "@/lib/permissions";
import { ProductsView } from "./products-view";

export const metadata: Metadata = { title: "Sản phẩm & kho – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function ProductsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <ProductsData searchParams={searchParams} />
    </Suspense>
  );
}

async function ProductsData({ searchParams }: { searchParams: Search }) {
  await connection();
  const viewer = await requireRole(CATALOG_VIEW_ROLES);
  const canEdit = canEditCatalog(viewer);
  const lowOnly = (await searchParams).status === "low"; // mở từ trang Tổng quan
  // Quản lý chỉ thấy giá và kho của chi nhánh mình
  const branchScope = canEdit ? {} : { id: viewer.homeBranchId ?? "__none__" };

  const [products, branches] = await Promise.all([
    prisma.product.findMany({
      orderBy: [{ category: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        category: true,
        brand: true,
        price: true,
        costPrice: canEdit, // giá nhập không gửi về trình duyệt của Quản lý
        commissionPercent: true,
        lowStockAt: true,
        isActive: true,
        branchPrices: { where: { branch: branchScope }, select: { branchId: true, price: true } },
        stocks: { where: { branch: { ...branchScope, isActive: true } }, select: { branchId: true, quantity: true } },
      },
    }),
    prisma.branch.findMany({ where: { ...branchScope, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
  ]);

  return <ProductsView key={String(lowOnly)} lowOnly={lowOnly} products={products.map((p) => ({ ...p, costPrice: p.costPrice ?? null }))} branches={branches} canEdit={canEdit} />;
}
