import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { billCode } from "@/lib/billing";
import { fromDb, isDate, toDb, vnDate } from "@/lib/dates";
import { canAdjustBills, canUseBranch, CLOSE_ROLES } from "@/lib/permissions";
import { askCancelScope, billScope, getBillingAccess } from "@/lib/pos-access";
import { PosHeader } from "../pos-header";
import type { BillRow } from "../types";
import { BillsView } from "./bills-view";

export const metadata: Metadata = { title: "Danh sách phiếu – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function BillsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <BillsData searchParams={searchParams} />
    </Suspense>
  );
}

async function BillsData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await getCurrentUser();
  const [{ branches }, sp] = await Promise.all([getBillingAccess(user), searchParams]);
  const branch = branches.find((b) => b.id === sp.branch);
  const today = vnDate();
  const date = isDate(sp.date) ? sp.date : today;

  const bills = await prisma.bill.findMany({
    where: { businessDate: toDb(date), AND: [billScope(user, branches), branch ? { branchId: branch.id } : {}] },
    orderBy: { createdAt: "desc" },
    include: {
      branch: { select: { name: true } },
      customer: { select: { fullName: true, phone: true } },
      createdBy: { select: { fullName: true } },
      cancelledBy: { select: { fullName: true } },
      cancelAskedBy: { select: { fullName: true } },
      tipUser: { select: { fullName: true } },
      lines: { orderBy: { sort: "asc" }, include: { staff: { include: { user: { select: { fullName: true } } } } } },
    },
  });

  const seesPay = canAdjustBills(user); // hoa hồng của người khác: chỉ Quản lý, Admin
  const askable = askCancelScope(user, branches);
  const mayAsk = (b: { branchId: string; createdById: string }) => (askable.branchId ? askable.branchId.in.includes(b.branchId) : askable.createdById === b.createdById);
  const rows = bills.map<BillRow>((b) => ({
    id: b.id,
    code: billCode(fromDb(b.businessDate), b.number),
    branchName: b.branch.name,
    status: b.status,
    startedAt: b.startedAt.toISOString(),
    createdAt: b.createdAt.toISOString(),
    createdBy: b.createdBy.fullName,
    customer: b.customer && { name: b.customer.fullName, phone: b.customer.phone },
    subtotal: b.subtotal,
    discount: b.discount,
    discountReason: b.discountReason,
    total: b.total,
    paymentMethod: b.paymentMethod,
    transferRef: b.transferRef,
    tip: b.tip,
    tipName: b.tipUser?.fullName ?? null,
    tipPaid: !!b.tipCloseId,
    note: b.note,
    cancelledBy: b.cancelledBy?.fullName ?? null,
    cancelReason: b.cancelReason,
    canCancel: b.status === "PAID" && !b.cashCloseId && seesPay && canUseBranch(user, b.branchId),
    canAsk: b.status === "PAID" && !b.cashCloseId && (!b.cancelAskedAt || !!b.cancelRefusedAt) && mayAsk(b),
    ask: b.cancelAskedAt && { by: b.cancelAskedBy?.fullName ?? "", reason: b.cancelAskReason ?? "", refused: b.cancelRefusedAt && (b.cancelRefusedNote ?? "") },
    overtime: b.overtime,
    overtimeNote: b.overtimeNote,
    mine: b.lines.flatMap((l) => l.staff).reduce<number | null>((n, s) => (s.userId === user.id ? (n ?? 0) + s.amount : n), null),
    lines: b.lines.map((l) => ({
      id: l.id,
      name: l.name,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      levelExtra: l.levelExtra,
      amount: l.amount,
      staff: l.staff.map((s) => ({ name: s.user.fullName, ...(seesPay || s.userId === user.id ? { rate: s.ratePercent, commission: s.amount } : { rate: null, commission: null }) })),
    })),
  }));

  return (
    <BillsView
      key={`${date}-${branch?.id}-${sp.bill}`}
      wanted={typeof sp.bill === "string" ? sp.bill : null}
      seesTotals={seesPay}
      header={
        <PosHeader
          canClose={CLOSE_ROLES.includes(user.role)}
          branches={branches}
          branchId={branch?.id ?? (branches.length === 1 ? branches[0].id : null)}
          allowAll
          extra={date === today ? "" : `&date=${date}`}
        />
      }
      bills={rows}
      date={date}
      today={today}
      branchQuery={branch && branches.length > 1 ? `&branch=${branch.id}` : ""}
      showBranch={!branch && branches.length > 1}
      ownOnly={user.role === "STAFF"}
    />
  );
}
