"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, ChevronLeft, ChevronRight, ClipboardList, Search } from "lucide-react";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import { addDays, dayMonth, isWeekend, longDay, WEEKDAY_SHORT } from "@/lib/dates";
import { DAY_OFF, shortBranch, type DayPlan, type WorkRules } from "@/lib/schedule";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { PositionBadge, StaffAvatar } from "../staff/staff-badges";
import { DaySheet } from "./day-sheet";
import { RulesSheet } from "./rules-sheet";
import type { BranchInfo, StaffWeek } from "./types";

const ALL = "all";
type Panel = { kind: "rules" } | { kind: "day"; staff: StaffWeek; index: number } | null;
type Props = {
  initialQuery: string;
  staff: StaffWeek[];
  branches: BranchInfo[];
  dates: string[];
  today: string;
  month: string;
  rules: WorkRules;
  isAdmin: boolean;
  ownBranchId: string | null;
};

const worksAt = (p: DayPlan, branchId: string) => p.kind === "WORK" && p.branchId === branchId;

export function ShiftsView({ initialQuery, staff, branches, dates, today, month, rules, isAdmin, ownBranchId }: Props) {
  const [q, setQ] = useState(initialQuery);
  const [branch, setBranch] = useState(ALL);
  const [day, setDay] = useState(() => Math.max(0, dates.indexOf(today))); // ngày đang xem trên điện thoại
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const nameOf = (id: string) => shortBranch(branches.find((b) => b.id === id)?.name ?? "");
  const keepQuery = q.trim() && `&q=${encodeURIComponent(q.trim())}`; // sang tuần khác vẫn giữ người đang tìm
  const match = (s: StaffWeek) => plainText(s.name).includes(plainText(q.trim()));

  // Mỗi chi nhánh: người của chi nhánh, rồi người được điều động tới trong tuần
  const groups = branches
    .filter((b) => (ownBranchId ? b.id === ownBranchId : branch === ALL || b.id === branch))
    .map((b) => {
      const own = staff.filter((s) => s.homeBranchId === b.id);
      const guests = staff.filter((s) => s.homeBranchId !== b.id && s.days.some((p) => worksAt(p, b.id)));
      const everyone = [...own, ...guests];
      const summary = dates.map((d, i) => {
        const working = everyone.filter((s) => worksAt(s.days[i], b.id));
        const off = own.filter((s) => s.days[i].kind === "OFF").length;
        const known = working.length > 0 || own.some((s) => s.days[i].kind !== "NONE");
        const warning =
          d < today || !known
            ? null
            : !working.some((s) => s.position === "MAIN_BARBER")
              ? "Thiếu thợ chính"
              : off > rules.maxOffPerBranch
                ? `Quá ${rules.maxOffPerBranch} người nghỉ`
                : null;
        return { working: working.length, off, known, warning };
      });
      return { branch: b, summary, own: own.filter(match), guests: guests.filter(match), total: everyone.length };
    })
    .filter((g) => (q.trim() ? g.own.length + g.guests.length > 0 : g.branch.isActive || g.total > 0));

  const todayIndex = dates.indexOf(today);
  const todayPlans = todayIndex < 0 ? [] : staff.map((s) => ({ s, p: s.days[todayIndex] }));
  const todayText = [
    `${todayPlans.filter(({ p }) => p.kind === "WORK").length} người đi làm`,
    `${todayPlans.filter(({ p }) => p.kind === "OFF").length} người nghỉ`,
    `${todayPlans.filter(({ s, p }) => p.kind === "WORK" && p.branchId !== s.homeBranchId).length} điều động`,
  ].join(" · ");

  const cell = (s: StaffWeek, i: number, groupId: string) => (
    <PlanButton
      staff={s}
      date={dates[i]}
      plan={s.homeBranchId === groupId || worksAt(s.days[i], groupId) ? s.days[i] : { kind: "NONE" }}
      groupId={groupId}
      late={s.late[i]}
      rules={rules}
      nameOf={nameOf}
      onClick={() => setPanel({ kind: "day", staff: s, index: i })}
    />
  );
  const person = (s: StaffWeek, isGuest: boolean) => (
    <div className="flex items-center gap-2.5">
      <StaffAvatar name={s.name} position={s.position} className="size-8" />
      <div className="min-w-0">
        <p className="truncate font-medium">{s.name}</p>
        {isGuest ? (
          <p className="truncate text-xs text-sky-800">Từ {nameOf(s.homeBranchId)}</p>
        ) : (
          <p className={cn("text-xs text-muted-foreground tabular-nums", s.monthlyUsed > rules.monthlyOffDays && "text-red-700")}>
            Nghỉ T{Number(month.slice(5))}: {s.monthlyUsed}/{rules.monthlyOffDays}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6 fit:h-[calc(100svh-3.5rem)]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ca làm & điều động</h1>
          <p className="text-muted-foreground">
            {todayIndex >= 0 ? `Hôm nay: ${todayText}` : `Cả ngày ${rules.workStart} đến ${rules.workEnd}. Bấm vào ô để đổi lịch.`}
          </p>
        </div>
        {isAdmin && (
          <Button variant="outline" onClick={() => setPanel({ kind: "rules" })} className="h-10 gap-2 px-4">
            <ClipboardList className="size-4" /> Quy định làm việc
          </Button>
        )}
      </div>

      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      <Card className="gap-0 overflow-hidden p-0 fit:min-h-104 fit:flex-1">
        <div className="flex shrink-0 flex-col gap-3 border-b p-3 sm:p-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="size-9" aria-label="Tuần trước" nativeButton={false} render={<Link href={`/shifts?week=${addDays(dates[0], -7)}${keepQuery}`} />}>
              <ChevronLeft className="size-4" />
            </Button>
            <p className="min-w-32 flex-1 text-center font-medium tabular-nums">
              {dayMonth(dates[0])} – {dayMonth(dates[6])}/{dates[6].slice(0, 4)}
            </p>
            <Button variant="outline" size="icon" className="size-9" aria-label="Tuần sau" nativeButton={false} render={<Link href={`/shifts?week=${addDays(dates[0], 7)}${keepQuery}`} />}>
              <ChevronRight className="size-4" />
            </Button>
            {todayIndex < 0 && (
              <Button variant="outline" className="h-9" nativeButton={false} render={<Link href="/shifts" />}>
                Tuần này
              </Button>
            )}
          </div>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm nhân viên…" aria-label="Tìm nhân viên" className="h-9 pl-9" />
          </div>
          {isAdmin && (
            <SimpleSelect
              value={branch}
              onValueChange={setBranch}
              className="h-9 lg:w-60"
              options={[{ value: ALL, label: "Tất cả chi nhánh" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
            />
          )}
        </div>

        {groups.length === 0 && <p className="flex flex-1 items-center justify-center py-16 font-medium">Không tìm thấy nhân viên nào</p>}

        {/* Máy tính, máy tính bảng: cả tuần */}
        {groups.length > 0 && (
          <div className="hidden min-h-0 flex-1 overflow-auto overscroll-contain [scrollbar-width:thin] md:block">
            <table className="w-full min-w-230 table-fixed border-separate border-spacing-0 text-sm">
              <thead className="sticky top-0 z-20 bg-card">
                <tr>
                  <th className="sticky left-0 z-10 w-52 border-b bg-card px-4 text-left font-medium">Nhân viên</th>
                  {dates.map((d, i) => (
                    <th key={d} className={cn("border-b border-l py-2 font-medium", isWeekend(d) && "bg-muted/50", d === today && "bg-primary/15")}>
                      {WEEKDAY_SHORT[i]}
                      <span className="block text-xs font-normal text-muted-foreground tabular-nums">{d === today ? "Hôm nay" : dayMonth(d)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.branch.id}>
                    <tr className="bg-muted">
                      <th scope="rowgroup" className="sticky left-0 z-10 border-b bg-muted px-4 py-2 text-left font-semibold">
                        {shortBranch(g.branch.name)}
                      </th>
                      {g.summary.map((x, i) => (
                        <td key={i} className="border-b border-l px-1 py-1.5 text-center text-xs text-muted-foreground tabular-nums">
                          {x.known && `${x.working} làm${x.off ? ` · ${x.off} nghỉ` : ""}`}
                          {x.warning && <Warning text={x.warning} />}
                        </td>
                      ))}
                    </tr>
                    {[...g.own, ...g.guests].map((s) => (
                      <tr key={s.id}>
                        <td className="sticky left-0 z-10 border-b bg-card px-4 py-2">{person(s, s.homeBranchId !== g.branch.id)}</td>
                        {dates.map((d, i) => (
                          <td key={d} className={cn("h-14 border-b border-l p-1", isWeekend(d) && "bg-muted/30", d === today && "bg-primary/5")}>
                            {cell(s, i, g.branch.id)}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {g.total === 0 && (
                      <tr>
                        <td colSpan={8} className="border-b px-4 py-4 text-muted-foreground">
                          Chi nhánh chưa có nhân viên. {isAdmin && "Bấm vào lịch của người ở chi nhánh khác để điều động sang."}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Điện thoại: từng ngày */}
        {groups.length > 0 && (
          <div className="md:hidden">
            <div className="grid grid-cols-7 gap-1 border-b p-2">
              {dates.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={i === day}
                  aria-label={longDay(d)}
                  onClick={() => setDay(i)}
                  className={cn("rounded-lg py-1.5 text-center text-sm font-medium", d === today && "text-primary", i === day && "bg-primary text-primary-foreground")}
                >
                  {WEEKDAY_SHORT[i]}
                  <span className="block text-xs font-normal tabular-nums">{d.slice(8)}</span>
                </button>
              ))}
            </div>
            {groups.map((g) => (
              <section key={g.branch.id}>
                <div className="flex items-center justify-between gap-2 border-b bg-muted px-3 py-2">
                  <h2 className="text-sm font-semibold">{shortBranch(g.branch.name)}</h2>
                  <div className="text-right text-xs text-muted-foreground tabular-nums">
                    {g.summary[day].working} làm · {g.summary[day].off} nghỉ
                    {g.summary[day].warning && <Warning text={g.summary[day].warning} />}
                  </div>
                </div>
                <ul className="divide-y border-b">
                  {[...g.own, ...g.guests.filter((s) => worksAt(s.days[day], g.branch.id))].map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 p-3">
                      <div className="min-w-0 space-y-1">
                        {person(s, s.homeBranchId !== g.branch.id)}
                        <PositionBadge position={s.position} level={s.level} />
                      </div>
                      <div className="h-11 w-32 shrink-0 text-sm">{cell(s, day, g.branch.id)}</div>
                    </li>
                  ))}
                  {g.total === 0 && <li className="p-3 text-sm text-muted-foreground">Chi nhánh chưa có nhân viên.</li>}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>

      <Sheet open={!!panel} onOpenChange={(o) => !o && setPanel(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-lg">
          {panel?.kind === "rules" && <RulesSheet rules={rules} onCancel={() => setPanel(null)} onDone={done} />}
          {panel?.kind === "day" && (
            <DaySheet
              key={`${panel.staff.id}-${panel.index}`}
              staff={panel.staff}
              date={dates[panel.index]}
              plan={panel.staff.days[panel.index]}
              branches={branches}
              rules={rules}
              month={month}
              late={dates[panel.index] <= today && panel.staff.days[panel.index].kind === "WORK" ? panel.staff.late[panel.index] : null}
              isAdmin={isAdmin}
              onCancel={() => setPanel(null)}
              onDone={done}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );

  function done(text: string) {
    setPanel(null);
    setNotice({ tone: "success", text });
  }
}

function Warning({ text }: { text: string }) {
  return (
    <p className="flex items-center justify-center gap-1 font-medium text-red-700">
      <AlertTriangle className="size-3 shrink-0" /> {text}
    </p>
  );
}

// Một ô lịch: người + ngày. Bấm để đổi
function PlanButton({
  staff,
  date,
  plan,
  groupId,
  late,
  rules,
  nameOf,
  onClick,
}: {
  staff: StaffWeek;
  date: string;
  plan: DayPlan;
  groupId: string;
  late: boolean;
  rules: WorkRules;
  nameOf: (id: string) => string;
  onClick: () => void;
}) {
  if (plan.kind === "NONE") return <div className="grid size-full place-items-center text-muted-foreground/50">–</div>;

  const hours = plan.kind === "WORK" ? `${plan.start}–${plan.end}` : "";
  const customHours = plan.kind === "WORK" && (plan.start !== rules.workStart || plan.end !== rules.workEnd);
  const away = plan.kind === "WORK" && plan.branchId !== groupId;
  const guest = plan.kind === "WORK" && staff.homeBranchId !== groupId;

  let tone = "text-muted-foreground hover:bg-muted";
  let label: React.ReactNode = "Cả ngày";
  let text = "Làm cả ngày";
  if (plan.kind === "OFF") {
    tone = DAY_OFF[plan.type].badge;
    label = DAY_OFF[plan.type].short;
    text = DAY_OFF[plan.type].label;
  } else if (away) {
    tone = "bg-sky-100 text-sky-900";
    label = (
      <span className="flex max-w-full items-center gap-1">
        <ArrowRight className="size-3 shrink-0" /> <span className="line-clamp-2 text-left">{nameOf(plan.branchId)}</span>
      </span>
    );
    text = `Điều động sang ${nameOf(plan.branchId)}, ${hours}`;
  } else if (guest) {
    tone = "bg-sky-100 text-sky-900";
    label = customHours ? hours : "Cả ngày";
    text = `Điều động tới, ${hours}`;
  } else if (customHours) {
    tone = "bg-amber-100 text-amber-900";
    label = hours;
    text = `Làm ${hours}`;
  }
  const full = [`${staff.name}, ${longDay(date)}: ${text}${late ? ", đi muộn" : ""}`, plan.note].filter(Boolean).join(". ");

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!staff.editable}
      title={full}
      aria-label={full}
      className={cn(
        "flex size-full items-center justify-center rounded-md px-1.5 text-center text-xs leading-tight font-medium tabular-nums transition enabled:hover:ring-2 enabled:hover:ring-primary/40",
        tone,
      )}
    >
      <span className="min-w-0">
        {label}
        {late && <span className="block font-semibold text-red-700">Muộn</span>}
      </span>
    </button>
  );
}
