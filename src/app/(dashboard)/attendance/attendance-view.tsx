"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight, ClipboardCheck, Pencil } from "lucide-react";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { AutoRefresh } from "@/components/overview/auto-refresh";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import { addDays, longDay } from "@/lib/dates";
import { POSITION_LABEL } from "@/lib/labels";
import { shortBranch } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { editAttendance } from "./actions";
import { AttendanceTabs } from "./tabs";
import { CLOCK_STATUS, type ClockRow } from "./types";

const ALL = "all";
type Props = { rows: ClockRow[]; date: string; today: string; grace: number; branches: { id: string; name: string }[]; unpinned: string[] };

export function AttendanceView({ rows, date, today, grace, branches, unpinned }: Props) {
  const router = useRouter();
  const [branch, setBranch] = useState(ALL);
  const [editing, setEditing] = useState<ClockRow | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const shown = rows.filter((r) => branch === ALL || r.branchId === branch);
  const go = (d: string) => router.push(`/attendance?date=${d}`);
  const tiles = [
    { label: "Có ca", value: shown.length },
    { label: "Đã vào ca", value: shown.filter((r) => r.inAt).length },
    { label: "Đi muộn", value: shown.filter((r) => r.late).length },
    { label: "Chưa vào ca", value: shown.filter((r) => r.status === "MISSING").length },
  ];

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <AutoRefresh />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Chấm công</h1>
          <p className="text-muted-foreground">Vào ca trễ quá {grace} phút thì web tự ghi đi muộn.</p>
        </div>
        <AttendanceTabs active="day" />
      </div>
      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />
      {unpinned.length > 0 && (
        <p className="flex gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {unpinned.map(shortBranch).join(", ")} chưa ghim vị trí nên nhân viên chưa chấm công được. Admin ghim ở trang Chi nhánh.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border bg-card px-4 py-3 shadow-xs">
            <dt className="text-sm text-muted-foreground">{t.label}</dt>
            <dd className="text-xl font-semibold tabular-nums sm:text-2xl">{t.value}</dd>
          </div>
        ))}
      </dl>

      <Card className="gap-0 overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="size-9" aria-label="Ngày trước" onClick={() => go(addDays(date, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <Input type="date" aria-label="Ngày" value={date} max={today} onChange={(e) => e.target.value && go(e.target.value)} className="h-9 flex-1 sm:w-40" />
            <Button variant="outline" size="icon" className="size-9" aria-label="Ngày sau" disabled={date >= today} onClick={() => go(addDays(date, 1))}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
          {branches.length > 1 && <SimpleSelect value={branch} onValueChange={setBranch} className="h-9 sm:w-60" options={[{ value: ALL, label: "Tất cả chi nhánh" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />}
        </div>
        {shown.length === 0 && <p className="px-4 py-12 text-center font-medium">{longDay(date)} không có ai có ca</p>}
        <ul className="divide-y">
          {shown.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-center md:gap-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{[r.position && POSITION_LABEL[r.position], branches.length > 1 && shortBranch(r.branch), `ca ${r.start}–${r.end}`].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="min-w-0 text-sm">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", CLOCK_STATUS[r.status].badge)}>{CLOCK_STATUS[r.status].label}</span>
                    {r.inAt && (
                      <span className="tabular-nums">
                        Vào {r.inAt}
                        {r.outAt && `, ra ${r.outAt}`}
                      </span>
                    )}
                    {r.earlyMinutes > 0 && <b className="font-medium text-red-700">Về sớm {r.earlyMinutes} phút</b>}
                    {r.late ? <b className="font-medium text-red-700">Đi muộn{r.lateMinutes > 0 && ` ${r.lateMinutes} phút`}</b> : r.lateMinutes > 0 && <span className="text-muted-foreground">Trễ {r.lateMinutes} phút, đã bỏ qua</span>}
                  </p>
                  {r.inMeters !== null && (
                    <p className="text-muted-foreground">
                      Cách quán {r.inMeters} m lúc vào{r.outMeters !== null && `, ${r.outMeters} m lúc ra`}
                    </p>
                  )}
                  {r.edited && <p className="break-words text-muted-foreground">{r.edited}</p>}
                </div>
              </div>
              {r.canEdit && r.status !== "WAITING" ? (
                <Button variant="outline" size="icon" className="size-10 shrink-0" aria-label={`${r.inAt ? "Sửa" : "Chấm bù"} cho ${r.name}`} onClick={() => setEditing(r)}>
                  <Pencil className="size-4" />
                </Button>
              ) : (
                <span className="hidden size-10 shrink-0 md:block" />
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          {editing && (
            <EditForm
              key={editing.id}
              row={editing}
              date={date}
              onCancel={() => setEditing(null)}
              onDone={(text) => {
                setEditing(null);
                setNotice({ tone: "success", text });
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function EditForm({ row, date, onCancel, onDone }: { row: ClockRow; date: string; onCancel: () => void; onDone: (text: string) => void }) {
  const [start, setStart] = useState(row.inAt ?? row.start);
  const [end, setEnd] = useState(row.outAt ?? "");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const submit = () => {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await editAttendance({ userId: row.id, date, start, end, note });
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  };
  return (
    <SheetForm icon={ClipboardCheck} title={row.inAt ? "Sửa chấm công" : "Chấm bù"} subtitle={`${row.name}, ${longDay(date)}`} error={serverError} pending={pending} submitLabel="Lưu chấm công" onCancel={onCancel} onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Giờ vào" htmlFor="start" error={errors.start} hint={`Ca bắt đầu ${row.start}`}>
          <Input id="start" type="time" value={start} onChange={(e) => setStart(e.target.value)} className="h-10" aria-invalid={!!errors.start} />
        </FormField>
        <FormField label="Giờ ra" htmlFor="end" error={errors.end} hint="Để trống nếu chưa về">
          <Input id="end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="h-10" aria-invalid={!!errors.end} />
        </FormField>
      </div>
      <FormField label="Lý do" htmlFor="note" error={errors.note} hint="Lý do, giờ cũ và tên bạn được ghi lại để Admin xem.">
        <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Điện thoại hết pin, quên ra ca…" className="h-10" autoComplete="off" aria-invalid={!!errors.note} />
      </FormField>
      <p className="text-sm text-muted-foreground">Đổi giờ vào thì web tính lại đi muộn cho ngày này.</p>
    </SheetForm>
  );
}
