import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { billCode, earlierGaps } from "@/lib/billing";
import { fromDb } from "@/lib/dates";
import { CLOSE_ROLES } from "@/lib/permissions";
import { CANCEL_PENDING, getBillingAccess } from "@/lib/pos-access";
import { PosHeader } from "../pos-header";
import { CloseView } from "./close-view";

export const metadata: Metadata = { title: "Chốt ca – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function ClosePage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <CloseData searchParams={searchParams} />
    </Suspense>
  );
}

async function CloseData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await requireRole(CLOSE_ROLES);
  const [{ branches, reason }, { branch: wanted }] = await Promise.all([getBillingAccess(user), searchParams]);
  const branch = branches.find((b) => b.id === wanted) ?? branches[0];
  const header = <PosHeader canClose branches={branches} branchId={branch?.id ?? null} />;
  if (!branch) {
    return (
      <div className="flex flex-col gap-5 p-4 sm:p-6">
        {header}
        <p className="rounded-xl border bg-card px-6 py-16 text-center">{reason}</p>
      </div>
    );
  }

  const open = { branchId: branch.id, cashCloseId: null, status: "PAID" as const };
  // Tiền phải có KHÔNG gửi xuống màn hình: đếm xong bấm Kiểm tra mới biết
  const [billCount, wrong, tips, closes] = await Promise.all([
    prisma.bill.count({ where: open }),
    prisma.bill.findMany({ where: { ...open, ...CANCEL_PENDING }, orderBy: { createdAt: "asc" }, select: { id: true, number: true, businessDate: true } }),
    prisma.bill.groupBy({ by: ["tipUserId"], where: { branchId: branch.id, status: "PAID", tip: { gt: 0 }, tipCloseId: null }, _sum: { tip: true } }),
    prisma.cashClose.findMany({ where: { branchId: branch.id }, orderBy: { closedAt: "desc" }, take: 30, include: { closedBy: { select: { fullName: true } }, counts: { orderBy: { at: "asc" }, select: { counted: true, expected: true } } } }),
  ]);
  const people = await prisma.user.findMany({ where: { id: { in: tips.flatMap((t) => (t.tipUserId ? [t.tipUserId] : [])) } }, select: { id: true, fullName: true } });

  return (
    <CloseView
      // Chốt xong hoặc có phiếu mới thì làm mới các ô
      key={`${branch.id}-${closes[0]?.id}-${billCount}`}
      header={header}
      branchId={branch.id}
      openingCash={closes[0]?.leftInDrawer ?? null}
      billCount={billCount}
      wrong={wrong.map((b) => {
        const date = fromDb(b.businessDate);
        return { id: b.id, code: billCode(date, b.number), href: `/pos/bills?date=${date}&branch=${branch.id}&bill=${b.id}` };
      })}
      tips={tips.map((t) => ({ userId: t.tipUserId!, name: people.find((p) => p.id === t.tipUserId)?.fullName ?? "", amount: t._sum.tip ?? 0 }))}
      closes={closes.map((c) => ({
        id: c.id,
        closedAt: c.closedAt.toISOString(),
        closedBy: c.closedBy.fullName,
        cashIn: c.cashIn,
        tipPaid: c.tipPaid,
        expense: c.expense,
        expectedCash: c.expectedCash,
        countedCash: c.countedCash,
        leftInDrawer: c.leftInDrawer,
        note: c.note,
        earlier: earlierGaps(c.counts),
      }))}
    />
  );
}
