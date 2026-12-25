import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { toMinutes } from "@/lib/appointments";
import { isDate, toDb, vnDate, vnTime } from "@/lib/dates";
import { canManage, SHIFT_VIEW_ROLES } from "@/lib/permissions";
import { planOf, planSelect } from "@/lib/pos-access";
import { getWorkRules } from "@/lib/work-rules";
import { AttendanceView } from "./attendance-view";
import type { ClockRow } from "./types";

export const metadata: Metadata = { title: "Chấm công – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function AttendancePage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <AttendanceData searchParams={searchParams} />
    </Suspense>
  );
}

async function AttendanceData({ searchParams }: { searchParams: Search }) {
  await connection();
  const viewer = await requireRole(SHIFT_VIEW_ROLES);
  const isAdmin = viewer.role === "ADMIN";
  const mine = viewer.homeBranchId ?? "__none__";
  const { date: wanted } = await searchParams;
  const now = new Date();
  const today = vnDate(now);
  const date = isDate(wanted) && wanted <= today ? wanted : today;

  const [rules, branches, users] = await Promise.all([
    getWorkRules(),
    prisma.branch.findMany({ where: isAdmin ? {} : { id: mine }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, latitude: true, isActive: true } }),
    prisma.user.findMany({
      where: { role: { not: "ADMIN" }, ...(!isAdmin && { OR: [{ homeBranchId: mine }, { shifts: { some: { branchId: mine, workDate: toDb(date) } } }] }) },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        fullName: true,
        role: true,
        position: true,
        homeBranchId: true,
        isSystemAdmin: true,
        isActive: true,
        createdAt: true,
        ...planSelect(date),
        attendances: { where: { date: toDb(date) }, include: { editedBy: { select: { fullName: true } } } },
        payEntries: { where: { type: "LATE", date: toDb(date) }, select: { id: true } },
      },
    }),
  ]);

  const minutes = toMinutes(vnTime(now));
  const rows = users.flatMap<ClockRow>((u) => {
    const plan = planOf(u, rules);
    const a = u.attendances[0];
    if (plan?.kind !== "WORK" || vnDate(u.createdAt) > date || (!u.isActive && !a)) return [];
    const branch = branches.find((b) => b.id === plan.branchId);
    if (!branch) return []; // Quản lý: người của mình đang làm ở nơi khác
    const over = date < today || minutes >= toMinutes(plan.end);
    const status = a ? (a.outAt ? "DONE" : over ? "NO_OUT" : "WORKING") : date < today || minutes > toMinutes(plan.start) + rules.lateGrace ? "MISSING" : "WAITING";
    const guest = u.homeBranchId !== mine && plan.branchId === mine && (u.role === "STAFF" || u.role === "CASHIER");
    return [
      {
        id: u.id,
        name: u.fullName,
        position: u.position,
        branchId: branch.id,
        branch: branch.name,
        start: plan.start,
        end: plan.end,
        inAt: a ? vnTime(a.inAt) : null,
        outAt: a?.outAt ? vnTime(a.outAt) : null,
        inMeters: a?.inMeters ?? null,
        outMeters: a?.outMeters ?? null,
        lateMinutes: a?.lateMinutes ?? 0,
        earlyMinutes: a?.earlyMinutes ?? 0,
        late: u.payEntries.length > 0,
        edited: a?.editedBy ? `${a.editedBy.fullName} sửa: ${a.editNote}` : null,
        canEdit: canManage(viewer, u) || (!isAdmin && guest),
        status,
      },
    ];
  });

  return (
    <AttendanceView
      key={date}
      rows={rows}
      date={date}
      today={today}
      grace={rules.lateGrace}
      branches={isAdmin ? branches.map((b) => ({ id: b.id, name: b.name })) : []}
      unpinned={branches.filter((b) => b.isActive && b.latitude === null).map((b) => b.name)}
    />
  );
}
