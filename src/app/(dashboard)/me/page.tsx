import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ChevronRight, Printer } from "lucide-react";
import { issuesOf, MonthTiles } from "@/components/attendance/month-days";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { MonthSwitch } from "@/components/dashboard/month-switch";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getMonthAttendance } from "@/lib/attendance-month";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { addDays, dateRange, fromDb, isWeekend, longDay, monthBounds, monthOf, toDb, vnDate, vnTime } from "@/lib/dates";
import { vnd } from "@/lib/format";
import { isMonth, monthLabel, slipLines } from "@/lib/payroll";
import { planOf } from "@/lib/pos-access";
import { DAY_OFF, shortBranch } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { getWorkRules } from "@/lib/work-rules";
import { getSlip } from "../payroll/data";

export const metadata: Metadata = { title: "Lịch & thu nhập – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function MePage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <Me searchParams={searchParams} />
    </Suspense>
  );
}

const AHEAD = 7;

// Chỉ số liệu của chính người đang đăng nhập
async function Me({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await requireRole(["MANAGER", "CASHIER", "STAFF"]);
  const today = vnDate();
  const current = monthOf(today);
  const { month: wanted } = await searchParams;
  const month = isMonth(wanted) && wanted <= current ? wanted : current;
  const isCurrent = month === current;
  const { from, to } = monthBounds(month);
  const last = isCurrent ? addDays(today, AHEAD) : to;
  const range = { gte: toDb(from), lte: toDb(last) };

  const [rules, me, branches, daily, { locked, slip }, [attendance], waiting] = await Promise.all([
    getWorkRules(),
    prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        homeBranchId: true,
        createdAt: true,
        shifts: { where: { workDate: range }, select: { workDate: true, branchId: true, startAt: true, endAt: true, note: true } },
        daysOff: { where: { offDate: range }, select: { offDate: true, type: true, note: true } },
        attendances: { where: { date: range }, select: { date: true, inAt: true, outAt: true } },
      },
    }),
    prisma.branch.findMany({ select: { id: true, name: true } }),
    prisma.$queryRaw<{ date: string; amount: number; bills: number }[]>`
      SELECT b."businessDate"::text AS "date", SUM(s."amount")::float8 AS "amount", COUNT(DISTINCT b."id")::int AS "bills"
      FROM "BillStaff" s JOIN "BillLine" l ON l."id" = s."lineId" JOIN "Bill" b ON b."id" = l."billId"
      WHERE b."status" = 'PAID' AND s."userId" = ${user.id} AND b."businessDate" BETWEEN ${from}::date AND ${to}::date
      GROUP BY 1`,
    getSlip(month, user.id),
    getMonthAttendance(month, { id: user.id }),
    prisma.bill.count({ where: { status: "PAID", overtime: "PENDING", businessDate: { gte: toDb(from), lte: toDb(to) }, lines: { some: { staff: { some: { userId: user.id } } } } } }),
  ]);

  const since = vnDate(me.createdAt);
  const days = dateRange(from, last)
    .filter((d) => d >= since)
    .map((d) => {
      const plan = planOf({ homeBranchId: me.homeBranchId, shifts: me.shifts.filter((s) => fromDb(s.workDate) === d), daysOff: me.daysOff.filter((o) => fromDb(o.offDate) === d) }, rules);
      const a = me.attendances.find((x) => fromDb(x.date) === d);
      return {
        date: d,
        plan,
        away: plan?.kind === "WORK" && plan.branchId !== me.homeBranchId ? shortBranch(branches.find((b) => b.id === plan.branchId)?.name ?? "") : null,
        clock: a ? `Vào ${vnTime(a.inAt)}${a.outAt ? `, ra ${vnTime(a.outAt)}` : ""}` : null,
        issues: issuesOf(attendance?.days.find((x) => x.date === d) ?? null),
        work: daily.find((x) => x.date === d),
      };
    });
  const upcoming = days.filter((d) => d.date >= today);
  const past = days.filter((d) => d.date <= today && monthOf(d.date) === month).reverse();

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Lịch & thu nhập</h1>
        <MonthSwitch month={month} isCurrent={isCurrent} path="/me" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="border-b px-4 py-3">
            <h2 className="font-semibold">Thu nhập {monthLabel(month).toLowerCase()}</h2>
            <p className="text-sm text-muted-foreground">
              {locked ? "Đã chốt lương." : isCurrent ? "Tạm tính như thể bạn làm đủ tới cuối tháng. Số cuối cùng là khi Admin chốt lương." : "Tạm tính, Admin chưa chốt lương tháng này."}
            </p>
          </div>
          {!slip ? (
            <p className="px-4 py-8 text-center text-muted-foreground">Tháng này chưa có số liệu.</p>
          ) : (
            <>
              <dl className="divide-y">
                {slipLines(slip).map((l) => (
                  <div key={l.key} className="flex justify-between gap-4 px-4 py-2.5">
                    <dt>
                      {l.label}
                      {l.key === "base" && slip.baseSalary === null ? <span className="block text-sm text-muted-foreground">Admin chưa nhập nên chưa tính vào</span> : l.detail && <span className="block text-sm text-muted-foreground">{l.detail}</span>}
                    </dt>
                    <dd className="font-medium whitespace-nowrap tabular-nums">{l.key === "base" && slip.baseSalary === null ? "Chưa có" : vnd.format(l.amount)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 bg-muted/40 px-4 py-3 text-lg font-semibold">
                  <dt>{locked ? "Thực nhận" : "Tạm tính"}</dt>
                  <dd className="whitespace-nowrap tabular-nums">{vnd.format(slip.net)}</dd>
                </div>
              </dl>
              <Link href={`/me/commission?month=${month}`} className="flex items-center justify-between gap-3 border-t px-4 py-3 hover:bg-muted/50">
                <span>
                  <span className="block font-medium">Hoa hồng từng phiếu</span>
                  <span className={cn("block text-sm", waiting ? "text-amber-800" : "text-muted-foreground")}>{waiting ? `${waiting} phiếu ngoài giờ chờ duyệt, đang tính mức thường` : "Mỗi phiếu được bao nhiêu %, bao nhiêu tiền"}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
              {locked && (
                <div className="border-t p-3">
                  <Button variant="outline" className="h-10 w-full" nativeButton={false} render={<Link href={`/payslip/${month}/${user.id}`} target="_blank" prefetch={false} />}>
                    <Printer className="size-4" /> Xem phiếu lương
                  </Button>
                </div>
              )}
            </>
          )}
        </Card>

        <div className="grid gap-5">
          {isCurrent && (
            <Card className="gap-0 overflow-hidden p-0">
              <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                <h2 className="font-semibold">Lịch {AHEAD} ngày tới</h2>
                <Link href="/leave" className="text-sm font-medium underline underline-offset-4">
                  Xin nghỉ
                </Link>
              </div>
              <ul className="divide-y">
                {upcoming.map((d) => (
                  <li key={d.date} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className={cn(isWeekend(d.date) && "font-medium")}>{d.date === today ? "Hôm nay" : longDay(d.date)}</span>
                    <Plan day={d} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {attendance && (
            <Card className="gap-0 overflow-hidden p-0 [&_dl]:border-b-0">
              <h2 className="border-b px-4 py-3 font-semibold">Chuyên cần {monthLabel(month).toLowerCase()}</h2>
              <MonthTiles person={attendance} />
            </Card>
          )}
          <Card className="gap-0 overflow-hidden p-0">
            <div className="border-b px-4 py-3">
              <h2 className="font-semibold">Từng ngày trong tháng</h2>
              <p className="text-sm text-muted-foreground">Số tiền là hoa hồng của bạn. Bấm vào ngày để xem các phiếu.</p>
            </div>
            {past.length === 0 && <p className="px-4 py-8 text-center text-muted-foreground">Bạn chưa vào làm trong tháng này.</p>}
            <ul className="divide-y">
              {past.map((d) => (
                <li key={d.date}>
                  <Link href={`/pos/bills?date=${d.date}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-muted/50">
                    <span className="min-w-0">
                      <span className="block">{longDay(d.date)}</span>
                      <span className="block text-sm text-muted-foreground tabular-nums">
                        {d.plan?.kind === "OFF" ? DAY_OFF[d.plan.type].label : (d.clock ?? (d.issues.length ? null : "Không có chấm công"))}
                        {d.issues.length > 0 && (
                          <b className="font-medium text-red-700">
                            {d.clock && " · "}
                            {d.issues.join(", ")}
                          </b>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-medium tabular-nums">{vnd.format(d.work?.amount ?? 0)}</span>
                      <span className="block text-sm text-muted-foreground">{d.work?.bills ?? 0} phiếu</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Plan({ day }: { day: { plan: ReturnType<typeof planOf>; away: string | null } }) {
  const p = day.plan;
  if (p?.kind === "OFF") return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", DAY_OFF[p.type].badge)}>{DAY_OFF[p.type].label}</span>;
  if (p?.kind !== "WORK") return <span className="text-muted-foreground">Chưa xếp</span>;
  return (
    <span className="text-right tabular-nums">
      {p.start}–{p.end}
      {day.away && <span className="block text-sm text-sky-800">ở {day.away}</span>}
    </span>
  );
}
