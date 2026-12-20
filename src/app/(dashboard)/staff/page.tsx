import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { STAFF_MANAGER_ROLES } from "@/lib/permissions";
import { StaffView } from "./staff-view";
import type { StaffRow } from "./types";

export const metadata: Metadata = { title: "Nhân viên – Đoàn Barber" };

export default function StaffPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  return (
    <Suspense fallback={<StaffSkeleton />}>
      <StaffData searchParams={searchParams} />
    </Suspense>
  );
}

async function StaffData({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  await connection();
  const { branch: branchParam } = await searchParams;
  // Chỉ Admin và Quản lý được vào; Quản lý chỉ thấy chi nhánh của mình
  const viewer = await requireRole(STAFF_MANAGER_ROLES);
  const branchScope = viewer.role === "ADMIN" ? {} : { homeBranchId: viewer.homeBranchId ?? "__none__" };

  const [users, branches] = await Promise.all([
    prisma.user.findMany({
      where: branchScope,
      orderBy: [{ isSystemAdmin: "desc" }, { isActive: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        position: true,
        level: true,
        isActive: true,
        isSystemAdmin: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
        homeBranch: { select: { id: true, name: true } },
      },
    }),
    prisma.branch.findMany({
      where: { isActive: true, ...(viewer.role === "ADMIN" ? {} : { id: viewer.homeBranchId ?? "__none__" }) },
      orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
  ]);

  const rows: StaffRow[] = users.map((u) => ({
    ...u,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  }));

  return (
    <StaffView
      staff={rows}
      branches={branches}
      initialBranch={branches.some((b) => b.id === branchParam) ? branchParam : undefined}
      viewer={{ id: viewer.id, role: viewer.role, homeBranchId: viewer.homeBranchId }}
    />
  );
}

function StaffSkeleton() {
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-96" />
    </div>
  );
}
