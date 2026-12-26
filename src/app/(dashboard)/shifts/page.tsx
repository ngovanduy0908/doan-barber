import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { addDays, dateRange, fromDb, isDate, mondayOf, monthBounds, monthOf, toDb, vnDate, vnTime } from "@/lib/dates";
import { canManage, canTransferStaff, SHIFT_VIEW_ROLES } from "@/lib/permissions";
import { dayPlan, type DayPlan } from "@/lib/schedule";
import { getWorkRules } from "@/lib/work-rules";
import { ShiftsView } from "./shifts-view";
import type { StaffWeek } from "./types";

export const metadata: Metadata = { title: "Ca làm & điều động – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function ShiftsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <ShiftsData searchParams={searchParams} />
    </Suspense>
  );
}

async function ShiftsData({ searchParams }: { searchParams: Search }) {
  await connection();
  const viewer = await requireRole(SHIFT_VIEW_ROLES);
  const isAdmin = canTransferStaff(viewer);
  const { week, q } = await searchParams;

  const today = vnDate();
  const monday = mondayOf(isDate(week) ? week : today);
  const sunday = addDays(monday, 6);
  const dates = dateRange(monday, sunday);
  // Tuần vắt qua hai tháng: lấy tháng có hôm nay, không thì tháng của thứ 5
  const month = monthOf(dates.includes(today) ? today : dates[3]);
  const year = month.slice(0, 4);
  const mb = monthBounds(month);
  const weekRange = { gte: toDb(monday), lte: toDb(sunday) };

  // Quản lý: người chi nhánh mình + người được điều động tới trong tuần
  const mine = viewer.homeBranchId ?? "__none__";
  const scope = isAdmin ? {} : { OR: [{ homeBranchId: mine }, { shifts: { some: { branchId: mine, workDate: weekRange } } }] };

  const [rules, branches, users, offCounts] = await Promise.all([
    getWorkRules(),
    prisma.branch.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, isActive: true } }),
    prisma.user.findMany({
      where: { isActive: true, role: { not: "ADMIN" }, ...scope },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        fullName: true,
        role: true,
        position: true,
        level: true,
        isSystemAdmin: true,
        homeBranchId: true,
        createdAt: true,
        shifts: { where: { workDate: weekRange }, select: { branchId: true, workDate: true, startAt: true, endAt: true, note: true } },
        daysOff: { where: { offDate: weekRange }, select: { offDate: true, type: true, note: true } },
        payEntries: { where: { type: "LATE", date: weekRange }, select: { date: true } },
      },
    }),
    prisma.dayOff.groupBy({
      by: ["userId", "type"],
      where: {
        user: scope,
        OR: [
          { type: "MONTHLY", offDate: { gte: toDb(mb.from), lte: toDb(mb.to) } },
          { type: "ANNUAL", offDate: { gte: toDb(`${year}-01-01`), lte: toDb(`${year}-12-31`) } },
        ],
      },
      _count: true,
    }),
  ]);

  const used = (userId: string, type: string) => offCounts.find((c) => c.userId === userId && c.type === type)?._count ?? 0;

  const staff = users.flatMap<StaffWeek>((u) => {
    if (!u.homeBranchId) return [];
    const home = u.homeBranchId;
    const isGuest = !isAdmin && home !== mine; // người nơi khác sang: Quản lý chỉ thấy ngày họ làm ở đây
    const since = vnDate(u.createdAt);
    const days = dates.map<DayPlan>((d) => {
      if (d < since) return { kind: "NONE" };
      const s = u.shifts.find((x) => fromDb(x.workDate) === d);
      const plan = dayPlan(
        home,
        rules,
        u.daysOff.find((x) => fromDb(x.offDate) === d),
        s && { branchId: s.branchId, start: vnTime(s.startAt), end: vnTime(s.endAt), note: s.note },
      );
      return isGuest && !(plan.kind === "WORK" && plan.branchId === mine) ? { kind: "NONE" } : plan;
    });
    return [
      {
        id: u.id,
        name: u.fullName,
        position: u.position,
        level: u.level,
        homeBranchId: home,
        editable: canManage(viewer, u),
        since,
        monthlyUsed: isGuest ? 0 : used(u.id, "MONTHLY"),
        annualUsed: isGuest ? 0 : used(u.id, "ANNUAL"),
        days,
        late: dates.map((d, i) => days[i].kind === "WORK" && u.payEntries.some((e) => fromDb(e.date) === d)),
      },
    ];
  });

  return <ShiftsView key={monday} initialQuery={typeof q === "string" ? q : ""} staff={staff} branches={branches} dates={dates} today={today} month={month} rules={rules} isAdmin={isAdmin} ownBranchId={isAdmin ? null : mine} />;
}
