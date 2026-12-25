import type { MonthDay, MonthPerson } from "@/lib/attendance-month";
import { longDay } from "@/lib/dates";
import { DAY_OFF } from "@/lib/schedule";
import { cn } from "@/lib/utils";

export function MonthTiles({ person: p }: { person: MonthPerson }) {
  const tiles = [
    { label: "Ngày công", value: p.worked },
    { label: "Ngày nghỉ", value: p.off },
    { label: "Đi muộn", value: p.late, note: p.lateMinutes, bad: true },
    { label: "Về sớm", value: p.early, note: p.earlyMinutes, bad: true },
    { label: "Quên ra ca", value: p.noOut, bad: true },
    { label: "Không chấm", value: p.missing, bad: true },
  ];
  return (
    <dl className="grid grid-cols-3 gap-px border-b bg-border">
      {tiles.map((t) => (
        <div key={t.label} className="bg-card px-4 py-3">
          <dt className="text-sm text-muted-foreground">{t.label}</dt>
          <dd className={cn("text-lg font-semibold tabular-nums", t.bad && t.value > 0 && "text-red-700")}>{t.value}</dd>
          {!!t.note && <dd className="text-xs text-muted-foreground tabular-nums">{t.note} phút</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Những điều cần để ý trong một ngày */
export const issuesOf = (d: MonthDay | null) =>
  !d ? [] : [
    d.late && `Đi muộn${d.lateMinutes ? ` ${d.lateMinutes} phút` : ""}`,
    d.earlyMinutes > 0 && `Về sớm ${d.earlyMinutes} phút`,
    d.noOut && "Quên ra ca",
    d.missing && "Không chấm công",
  ].filter((x): x is string => !!x);

export function MonthDays({ days }: { days: MonthDay[] }) {
  return (
    <ul className="divide-y">
      {days.map((d) => {
        const issues = issuesOf(d);
        return (
          <li key={d.date} className="flex items-start justify-between gap-3 px-4 py-2.5">
            <span className="shrink-0">{longDay(d.date)}</span>
            <span className="text-right text-sm tabular-nums">
              {d.inAt ? `${d.inAt}–${d.outAt ?? "chưa ra"}` : d.off ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", DAY_OFF[d.off].badge)}>{DAY_OFF[d.off].label}</span> : !d.missing && <span className="text-muted-foreground">Chưa có chấm công</span>}
              {issues.length > 0 && <span className="block font-medium text-red-700">{issues.join(", ")}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
