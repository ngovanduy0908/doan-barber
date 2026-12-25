import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { monthBounds, monthOf, addDays, vnDate, vnDateTime } from "@/lib/dates";
import { isMonth } from "@/lib/payroll";
import { REVIEW_ROLES } from "@/lib/permissions";
import { getReview } from "@/lib/review";
import { ReviewView } from "./review-view";

export const metadata: Metadata = { title: "Cần xem lại – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function ReviewPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <ReviewData searchParams={searchParams} />
    </Suspense>
  );
}

async function ReviewData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await requireRole(REVIEW_ROLES);
  const now = new Date();
  const current = monthOf(vnDate(now));
  const { month: wanted } = await searchParams;
  const month = isMonth(wanted) && wanted <= current ? wanted : current;
  const { from, to } = monthBounds(month);
  const [{ reviewedAt }, branches] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { reviewedAt: true } }),
    prisma.branch.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
  ]);
  const review = await getReview(user.id, reviewedAt, { gte: vnDateTime(from, "00:00"), lt: vnDateTime(addDays(to, 1), "00:00") });

  return <ReviewView {...review} month={month} isCurrent={month === current} branches={branches} />;
}
