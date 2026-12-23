import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { getShopSetting } from "@/lib/shop-setting";
import { SettingsView } from "./settings-view";

export const metadata: Metadata = { title: "Cài đặt – Đoàn Barber" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <SettingsData />
    </Suspense>
  );
}

async function SettingsData() {
  await connection();
  await requireRole(["ADMIN"]);
  const [setting, branches] = await Promise.all([
    getShopSetting(),
    prisma.branch.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, staffCanBill: true } }),
  ]);
  return <SettingsView setting={setting} branches={branches} />;
}
