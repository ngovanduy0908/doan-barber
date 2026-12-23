import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { customerScope } from "@/lib/customer-scope";
import { vnDate } from "@/lib/dates";
import { CUSTOMER_VIEW_ROLES } from "@/lib/permissions";
import { plainText } from "@/lib/text";
import { CustomersView } from "./customers-view";

export const metadata: Metadata = { title: "Khách hàng – Đoàn Barber" };

const SIZES = [10, 20, 50];
type Search = Promise<Record<string, string | string[] | undefined>>;

export default function CustomersPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <CustomersData searchParams={searchParams} />
    </Suspense>
  );
}

// Khách tăng mãi theo thời gian nên tìm và chia trang ngay ở database
async function CustomersData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await requireRole(CUSTOMER_VIEW_ROLES);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const size = SIZES.includes(Number(sp.size)) ? Number(sp.size) : 20;
  const digits = q.replace(/[\s.]/g, "");
  const where = {
    AND: [customerScope(user), q ? { OR: [{ searchName: { contains: plainText(q) } }, ...(/^\d+$/.test(digits) ? [{ phone: { contains: digits } }] : [])] } : {}],
  };

  const total = await prisma.customer.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Math.floor(Number(sp.page)) || 1), pageCount);
  const customers = await prisma.customer.findMany({
    where,
    orderBy: [{ lastVisitAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    skip: (page - 1) * size,
    take: size,
    select: { id: true, fullName: true, phone: true, note: true, lastVisitAt: true },
  });
  const spent = await prisma.bill.groupBy({ by: ["customerId"], where: { customerId: { in: customers.map((c) => c.id) }, status: "PAID" }, _count: true, _sum: { total: true } });

  return (
    <CustomersView
      customers={customers.map((c) => {
        const s = spent.find((x) => x.customerId === c.id);
        return { id: c.id, fullName: c.fullName, phone: c.phone, note: c.note, lastVisit: c.lastVisitAt && vnDate(c.lastVisitAt), visits: s?._count ?? 0, spent: s?._sum.total ?? 0 };
      })}
      q={q}
      today={vnDate()}
      page={{ page, pageCount, size, sizes: SIZES, total, from: total ? (page - 1) * size + 1 : 0, to: Math.min(page * size, total) }}
    />
  );
}
