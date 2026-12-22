import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { CATALOG_VIEW_ROLES, canEditCatalog } from "@/lib/permissions";
import { ServicesView } from "./services-view";

export const metadata: Metadata = { title: "Dịch vụ & giá – Đoàn Barber" };

export default function ServicesPage() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <ServicesData />
    </Suspense>
  );
}

async function ServicesData() {
  await connection();
  const viewer = await requireRole(CATALOG_VIEW_ROLES);
  // Quản lý chỉ thấy giá của chi nhánh mình
  const branchScope = viewer.role === "ADMIN" ? {} : { id: viewer.homeBranchId ?? "__none__" };

  const [services, branches] = await Promise.all([
    prisma.service.findMany({
      orderBy: [{ category: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        category: true,
        price: true,
        isPriceFrom: true,
        durationMinutes: true,
        isActive: true,
        commissions: { select: { position: true, ratePercent: true }, orderBy: { position: "asc" } },
        levelExtras: { select: { level: true, amount: true }, orderBy: { level: "asc" } },
        branchPrices: { where: { branch: branchScope }, select: { branchId: true, price: true } },
      },
    }),
    prisma.branch.findMany({ where: { ...branchScope, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
  ]);

  return <ServicesView services={services} branches={branches} canEdit={canEditCatalog(viewer)} />;
}
