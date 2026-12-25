import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/lib/prisma";
import { fullAddress } from "@/lib/divisions";
import { requireRole } from "@/lib/auth";
import { BRANCH_VIEW_ROLES, canEditBranches } from "@/lib/permissions";
import type { Position } from "@/generated/prisma/enums";
import { BranchesView } from "./branches-view";
import type { BranchRow } from "./types";

export const metadata: Metadata = { title: "Chi nhánh – Đoàn Barber" };

export default function BranchesPage() {
  return (
    <Suspense fallback={<BranchesSkeleton />}>
      <BranchesData />
    </Suspense>
  );
}

async function BranchesData() {
  await connection();
  // Admin thấy toàn chuỗi; Quản lý chỉ xem chi nhánh của mình
  const viewer = await requireRole(BRANCH_VIEW_ROLES);
  const scope = viewer.role === "ADMIN" ? {} : { id: viewer.homeBranchId ?? "__none__" };

  // Số chủ chuỗi lấy thẳng từ tài khoản admin cố định, đổi số là mọi chi nhánh đổi theo
  const [owner, branches] = await Promise.all([
    prisma.user.findFirst({ where: { isSystemAdmin: true }, select: { phone: true } }),
    prisma.branch.findMany({
      where: scope,
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      include: {
        homeStaff: { where: { isActive: true }, orderBy: { createdAt: "asc" }, select: { fullName: true, role: true, position: true, phone: true } },
        _count: { select: { homeStaff: true, shifts: true, stockMovements: true, customers: true, bills: true, cashCloses: true, queueTickets: true, appointments: true, attendances: true } },
      },
    }),
  ]);

  const rows: BranchRow[] = branches.map((b) => {
    const byPosition: Partial<Record<Position, number>> = {};
    for (const s of b.homeStaff) if (s.position) byPosition[s.position] = (byPosition[s.position] ?? 0) + 1;
    const c = b._count;
    const managers = b.homeStaff.filter((s) => s.role === "MANAGER");
    return {
      id: b.id,
      name: b.name,
      address: b.address,
      provinceCode: b.provinceCode,
      wardCode: b.wardCode,
      fullAddress: fullAddress(b),
      location: b.latitude !== null && b.longitude !== null ? { lat: b.latitude, lng: b.longitude } : null,
      checkInRadius: b.checkInRadius,
      managerPhones: managers.flatMap((s) => (s.phone ? [{ name: s.fullName, phone: s.phone }] : [])),
      openTime: b.openTime,
      closeTime: b.closeTime,
      isActive: b.isActive,
      createdAt: b.createdAt.toISOString(),
      activeStaff: b.homeStaff.length,
      byPosition,
      managers: managers.map((s) => s.fullName),
      hasData: c.homeStaff + c.shifts + c.stockMovements + c.customers + c.bills + c.cashCloses + c.queueTickets + c.appointments + c.attendances > 0,
    };
  });

  return <BranchesView branches={rows} ownerPhone={owner?.phone ?? null} canEdit={canEditBranches(viewer)} />;
}

function BranchesSkeleton() {
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64" />
        ))}
      </div>
    </div>
  );
}
