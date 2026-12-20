import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { StaffView } from "./staff-view";
import type { StaffRow } from "./types";

export const metadata: Metadata = { title: "Nhân viên – Đoàn Barber" };

export default function StaffPage() {
  return (
    <Suspense fallback={<StaffSkeleton />}>
      <StaffData />
    </Suspense>
  );
}

async function StaffData() {
  await connection();
  await getCurrentUser();

  const [users, branches] = await Promise.all([
    prisma.user.findMany({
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
    prisma.branch.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
  ]);

  const rows: StaffRow[] = users.map((u) => ({
    ...u,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    createdAt: u.createdAt.toISOString(),
  }));

  return <StaffView staff={rows} branches={branches} />;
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
