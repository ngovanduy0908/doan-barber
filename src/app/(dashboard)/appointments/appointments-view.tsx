"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarPlus, ChevronLeft, ChevronRight, Pencil, Undo2, UserCheck, UserX, X } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { NoticeBanner } from "@/components/dashboard/notice-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import { LATE_AFTER, STATUS_LABEL } from "@/lib/appointments";
import { addDays, longDay, weekday, WEEKDAY_SHORT } from "@/lib/dates";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AppointmentSheet, type ServiceOption } from "./appointment-sheet";
import { useMoves } from "./use-moves";
import type { AppointmentRow } from "./types";

type Props = {
  branches: { id: string; name: string }[];
  branchId: string;
  date: string;
  today: string;
  week: { date: string; count: number }[];
  rows: AppointmentRow[];
  canAct: boolean;
  services: ServiceOption[];
  slots: string[];
};

export function AppointmentsView({ branches, branchId, date, today, week, rows, canAct, services, slots }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<{ row: AppointmentRow | null } | null>(null);
  const { notice, setNotice, ask, setAsk, pending, run, arrive, move } = useMoves();
  const url = (d: string, branch = branchId) => `/appointments?${branches.length > 1 ? `branch=${branch}&` : ""}date=${d}`;

  const booked = rows.filter((r) => r.status === "BOOKED");
  const rest = rows.filter((r) => r.status !== "BOOKED");

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Lịch hẹn</h1>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {branches.length > 1 ? (
            <SimpleSelect value={branchId} onValueChange={(v) => router.push(url(date, v))} className="h-11 w-full sm:w-64" options={branches.map((b) => ({ value: b.id, label: b.name }))} />
          ) : (
            <p className="text-sm text-muted-foreground">{branches[0].name}</p>
          )}
          {canAct && (
            <Button className="h-11 w-full px-6 text-base sm:w-auto" onClick={() => setForm({ row: null })}>
              <CalendarPlus className="size-5" /> Đặt lịch
            </Button>
          )}
        </div>
      </div>

      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      <nav aria-label="Chọn ngày" className="flex items-stretch gap-1">
        <Button variant="outline" size="icon" className="h-auto w-9 shrink-0" aria-label="Tuần trước" nativeButton={false} render={<Link href={url(addDays(date, -7))} />}>
          <ChevronLeft className="size-4" />
        </Button>
        <ul className="grid flex-1 grid-cols-7 gap-1">
          {week.map((d) => (
            <li key={d.date}>
              <Link
                href={url(d.date)}
                aria-current={d.date === date ? "date" : undefined}
                aria-label={`${longDay(d.date)}, ${d.count} lịch hẹn`}
                className={cn("flex flex-col items-center rounded-lg border bg-card py-2 text-sm tabular-nums hover:border-primary", d.date === date && "border-primary bg-primary/15", d.date < today && "text-muted-foreground")}
              >
                <span className="text-xs">{d.date === today ? "Nay" : WEEKDAY_SHORT[weekday(d.date)]}</span>
                <span className="font-semibold">
                  {d.date.slice(8)}
                  <span className="hidden sm:inline">/{d.date.slice(5, 7)}</span>
                </span>
                <span className="text-xs">
                  {d.count || "–"}
                  {d.count > 0 && <span className="hidden sm:inline"> hẹn</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Button variant="outline" size="icon" className="h-auto w-9 shrink-0" aria-label="Tuần sau" nativeButton={false} render={<Link href={url(addDays(date, 7))} />}>
          <ChevronRight className="size-4" />
        </Button>
      </nav>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">
            {longDay(date)} <span className="font-normal text-muted-foreground">{booked.length ? `còn ${booked.length} khách chưa tới` : ""}</span>
          </h2>
          {date !== today && (
            <Link href={url(today)} className="shrink-0 text-sm font-medium underline underline-offset-4">
              Về hôm nay
            </Link>
          )}
        </div>
        {booked.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{rows.length ? "Không còn khách nào chờ tới." : canAct && date >= today ? "Chưa có ai hẹn. Khách gọi hoặc nhắn thì bấm Đặt lịch." : "Không có lịch hẹn."}</p>
        ) : (
          <ul className="space-y-3">
            {booked.map((r) => (
              <li key={r.id}>
                <Card className="gap-3 p-4 md:flex-row md:items-center">
                  <Info row={r} late={date === today && r.overdue >= LATE_AFTER} />
                  {canAct && (
                    <div className="flex flex-wrap gap-2">
                      {date === today && (
                        <Button className="h-10 flex-1 sm:flex-none" disabled={pending} onClick={() => arrive(r)}>
                          <UserCheck className="size-4" /> Khách tới
                        </Button>
                      )}
                      {date >= today && (
                        <Button variant="outline" className="h-10" disabled={pending} onClick={() => setForm({ row: r })}>
                          <Pencil className="size-4" /> Sửa
                        </Button>
                      )}
                      {r.overdue > 0 ? (
                        <Button variant="outline" className="h-10" disabled={pending} onClick={() => move(r, "noShow")}>
                          <UserX className="size-4" /> Không tới
                        </Button>
                      ) : (
                        <Button variant="outline" className="h-10" disabled={pending} onClick={() => move(r, "cancel")}>
                          <X className="size-4" /> Hủy
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {rest.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Đã xong</h2>
          <Card className="gap-0 p-0">
            <ul className="divide-y">
              {rest.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <Info row={r} />
                  <Badge variant="secondary" className={cn(r.status === "ARRIVED" && "bg-emerald-100 text-emerald-900", r.status === "NO_SHOW" && "bg-red-100 text-red-900")}>
                    {STATUS_LABEL[r.status]}
                  </Badge>
                  {canAct && r.status !== "ARRIVED" && date >= today && (
                    <Button variant="ghost" size="sm" disabled={pending} onClick={() => move(r, "restore")}>
                      <Undo2 className="size-4" /> Đặt lại
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <Sheet open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
          {form && (
            <AppointmentSheet
              key={form.row?.id ?? "new"}
              row={form.row}
              branchId={branchId}
              branchName={branches.find((b) => b.id === branchId)!.name}
              initialDate={date < today ? today : date}
              today={today}
              services={services}
              slots={slots}
              onClose={() => setForm(null)}
              onDone={(text) => {
                setForm(null);
                setNotice({ tone: "success", text });
              }}
            />
          )}
        </SheetContent>
      </Sheet>
      <ConfirmDialog copy={ask?.copy ?? null} pending={pending} onClose={() => setAsk(null)} onConfirm={() => ask && run(ask.run)} />
    </div>
  );
}

function Info({ row: r, late }: { row: AppointmentRow; late?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 items-start gap-4">
      <div className="shrink-0 tabular-nums">
        <p className="text-2xl leading-none font-semibold">{r.time}</p>
        <p className="mt-1 text-xs text-muted-foreground">tới {r.end}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">
          {r.name}
          {r.phone ? (
            <a href={`tel:${r.phone}`} className="ml-2 font-normal whitespace-nowrap underline underline-offset-4">
              {formatPhone(r.phone)}
            </a>
          ) : (
            r.phoneTail && <span className="font-normal text-muted-foreground"> · …{r.phoneTail}</span>
          )}
        </p>
        <p className="text-sm text-muted-foreground">{[r.wanted ? `Thợ ${r.wanted.name}` : "Ai làm cũng được", ...r.services.map((s) => s.name)].join(", ")}</p>
        {r.note && <p className="text-sm break-words">{r.note}</p>}
        {late && <p className="text-sm font-medium text-red-700">Trễ {r.overdue} phút</p>}
        {r.problems.map((p) => (
          <p key={p} className="flex items-center gap-1 text-sm font-medium text-red-700">
            <AlertTriangle className="size-3.5 shrink-0" /> {p}
          </p>
        ))}
      </div>
    </div>
  );
}
