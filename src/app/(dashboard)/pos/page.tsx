import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { CalendarOff } from "lucide-react";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { priceAt } from "@/lib/catalog";
import { canAdjustBills, CLOSE_ROLES } from "@/lib/permissions";
import { toDb, vnDate, vnTime } from "@/lib/dates";
import { getBillingAccess, getRoster } from "@/lib/pos-access";
import { canServe } from "@/lib/queue";
import { getShopSetting } from "@/lib/shop-setting";
import { PosHeader } from "./pos-header";
import { PosView } from "./pos-view";

export const metadata: Metadata = { title: "Thu ngân – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function PosPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <PosData searchParams={searchParams} />
    </Suspense>
  );
}

async function PosData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await getCurrentUser();
  const [{ branches, reason }, { branch: wanted, ticket: ticketId }] = await Promise.all([getBillingAccess(user), searchParams]);
  const branch = branches.find((b) => b.id === wanted) ?? branches[0];
  const header = <PosHeader canClose={CLOSE_ROLES.includes(user.role)} branches={branches} branchId={branch?.id ?? null} />;

  if (!branch) {
    return (
      <div className="flex flex-col gap-5 p-4 sm:p-6">
        {header}
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-16 text-center">
          <CalendarOff className="size-8 text-muted-foreground" />
          <p className="max-w-md">{reason}</p>
        </div>
      </div>
    );
  }

  const branchPrices = { where: { branchId: branch.id }, select: { branchId: true, price: true } };
  const [roster, services, products, { bank }, tickets] = await Promise.all([
    getRoster(branch.id),
    prisma.service.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        category: true,
        price: true,
        isPriceFrom: true,
        durationMinutes: true,
        branchPrices,
        commissions: { select: { position: true, ratePercent: true } },
        levelExtras: { select: { level: true, amount: true } },
      },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, price: true, branchPrices, stocks: { where: { branchId: branch.id }, select: { quantity: true } } },
    }),
    getShopSetting(),
    prisma.queueTicket.findMany({
      where: { branchId: branch.id, businessDate: toDb(vnDate()), status: "SERVING", ...(user.role === "STAFF" && { staffId: user.id }) },
      orderBy: { startedAt: "asc" },
      select: { id: true, number: true, customerName: true, phone: true, wantedStaffId: true, staffId: true, startedAt: true, staff: { select: { fullName: true } } },
    }),
  ]);

  return (
    <PosView
      key={branch.id}
      header={header}
      branchId={branch.id}
      // Thu ngân, lễ tân không được chọn sẵn, kẻo sản phẩm nào cũng tính hoa hồng bán hàng cho họ
      selfId={roster.some((p) => p.id === user.id && canServe(p.position)) ? user.id : null}
      lockStart={user.role === "STAFF"}
      canDiscount={canAdjustBills(user)}
      roster={roster}
      services={services.map(({ branchPrices, ...s }) => ({ ...s, price: priceAt({ price: s.price, branchPrices }, branch.id) }))}
      products={products.map((p) => ({ id: p.id, name: p.name, price: priceAt(p, branch.id), stock: p.stocks[0]?.quantity ?? 0 }))}
      bank={bank}
      multiBranch={branches.length > 1}
      wantedTicket={typeof ticketId === "string" ? ticketId : null}
      serving={tickets.map((t) => ({
        id: t.id,
        number: t.number,
        name: t.customerName,
        phone: t.phone,
        staffId: t.staffId,
        staffName: t.staff?.fullName ?? "",
        asked: !!t.staffId && t.wantedStaffId === t.staffId,
        startTime: vnTime(t.startedAt!),
      }))}
    />
  );
}
