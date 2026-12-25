"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, CalendarOff, Check, Loader2, X } from "lucide-react";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { AutoRefresh } from "@/components/overview/auto-refresh";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { addDays, longDay } from "@/lib/dates";
import { DAY_OFF, shortBranch, type WorkRules } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { decideRequest, sendRequest, withdrawRequest } from "./actions";
import { LEAVE_STATUS, REQUEST_TYPES, type LeaveRow, type RequestType } from "./types";

type Props = {
  today: string;
  rules: WorkRules;
  showBranch: boolean;
  decide: { pending: LeaveRow[]; decided: LeaveRow[] } | null;
  own: { rows: LeaveRow[]; monthly: number; annual: number } | null;
};

const daysOf = (r: LeaveRow) => (r.days === 1 ? longDay(r.from) : `${longDay(r.from)} đến ${longDay(r.to)} (${r.days} ngày)`);

export function LeaveView({ today, rules, showBranch, decide, own }: Props) {
  const [asking, setAsking] = useState(false);
  const [deciding, setDeciding] = useState<{ row: LeaveRow; approve: boolean } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();
  const done = (text: string) => {
    setAsking(false);
    setDeciding(null);
    setNotice({ tone: "success", text });
  };

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <AutoRefresh />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Xin nghỉ</h1>
        {own && (
          <Button className="h-11 w-full px-6 text-base sm:w-auto" onClick={() => setAsking(true)}>
            <CalendarOff className="size-5" /> Gửi đơn xin nghỉ
          </Button>
        )}
      </div>
      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      {decide && (
        <section className="space-y-3">
          <h2 className="font-semibold">
            Chờ duyệt <span className="text-muted-foreground tabular-nums">({decide.pending.length})</span>
          </h2>
          {decide.pending.length === 0 ? (
            <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">Không có đơn nào chờ duyệt.</p>
          ) : (
            <ul className="space-y-3">
              {decide.pending.map((r) => (
                <li key={r.id}>
                  <Card className="gap-3 p-4 md:flex-row md:items-center">
                    <Info row={r} title={r.name} branch={showBranch} />
                    <div className="flex gap-2">
                      <Button className="h-10 flex-1" onClick={() => setDeciding({ row: r, approve: true })}>
                        <Check className="size-4" /> Duyệt
                      </Button>
                      <Button variant="outline" className="h-10 flex-1" onClick={() => setDeciding({ row: r, approve: false })}>
                        <X className="size-4" /> Không duyệt
                      </Button>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {own && (
        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">Đơn của bạn</h2>
            <p className="text-sm text-muted-foreground">
              Tháng này đã nghỉ {own.monthly}/{rules.monthlyOffDays} ngày, phép năm đã dùng {own.annual}/{rules.annualLeaveDays} ngày.
            </p>
          </div>
          <List rows={own.rows} empty="Bạn chưa gửi đơn nào.">
            {(r) =>
              r.status === "PENDING" && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const x = await withdrawRequest(r.id);
                      setNotice(x.ok ? { tone: "success", text: x.message } : { tone: "error", text: x.error });
                    })
                  }
                >
                  Rút đơn
                </Button>
              )
            }
          </List>
        </section>
      )}

      {decide && decide.decided.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">Đã xử lý gần đây</h2>
            <p className="text-sm text-muted-foreground">Muốn đổi đơn đã duyệt thì sửa ở trang Ca làm & điều động.</p>
          </div>
          <List rows={decide.decided} named branch={showBranch} empty="" />
        </section>
      )}

      <Sheet open={asking} onOpenChange={setAsking}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">{asking && own && <RequestForm today={today} rules={rules} used={own} onCancel={() => setAsking(false)} onDone={done} />}</SheetContent>
      </Sheet>
      <Dialog open={!!deciding} onOpenChange={(o) => !o && setDeciding(null)}>
        <DialogContent className="sm:max-w-md">{deciding && <DecideForm key={deciding.row.id} {...deciding} onCancel={() => setDeciding(null)} onDone={done} />}</DialogContent>
      </Dialog>
    </div>
  );
}

function List({ rows, empty, named, branch, children }: { rows: LeaveRow[]; empty: string; named?: boolean; branch?: boolean; children?: (r: LeaveRow) => React.ReactNode }) {
  if (!rows.length) return <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <Card className="gap-0 p-0">
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <Info row={r} title={named ? r.name : daysOf(r)} branch={branch} />
            <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", LEAVE_STATUS[r.status].badge)}>{LEAVE_STATUS[r.status].label}</span>
            {children?.(r)}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Info({ row: r, title, branch }: { row: LeaveRow; title: string; branch?: boolean }) {
  return (
    <div className="min-w-0 flex-1 basis-full md:basis-56">
      <p className="font-medium break-words">
        {title}
        {branch && r.branch && <span className="font-normal text-muted-foreground"> · {shortBranch(r.branch)}</span>}
      </p>
      {title === r.name && <p>{daysOf(r)}</p>}
      <p className="text-sm break-words text-muted-foreground">
        {DAY_OFF[r.type].label}
        {r.reason && `: ${r.reason}`}
      </p>
      <p className="text-sm break-words text-muted-foreground">
        Gửi {r.sentAt}
        {r.decidedBy && `, ${r.decidedBy} trả lời${r.reply ? `: ${r.reply}` : ""}`}
      </p>
    </div>
  );
}

function RequestForm({ today, rules, used, onCancel, onDone }: { today: string; rules: WorkRules; used: { monthly: number; annual: number }; onCancel: () => void; onDone: (text: string) => void }) {
  const first = addDays(today, rules.noticeDays);
  const [type, setType] = useState<RequestType>("MONTHLY");
  const [from, setFrom] = useState(first);
  const [to, setTo] = useState(first);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const usage: Record<RequestType, string | null> = {
    MONTHLY: `Tháng này đã nghỉ ${used.monthly}/${rules.monthlyOffDays} ngày`,
    ANNUAL: `Năm nay đã dùng ${used.annual}/${rules.annualLeaveDays} ngày`,
    UNPAID: null,
  };

  const submit = () => {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await sendRequest({ type, from, to, reason });
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  };

  return (
    <SheetForm icon={CalendarOff} title="Xin nghỉ" subtitle={`Nên báo trước ít nhất ${rules.noticeDays} ngày`} error={serverError} pending={pending} submitLabel="Gửi đơn" onCancel={onCancel} onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Từ ngày" htmlFor="from" error={errors.from} hint={from && longDay(from)}>
          <Input
            id="from"
            type="date"
            value={from}
            min={today}
            onChange={(e) => {
              setFrom(e.target.value);
              if (to < e.target.value || to === from) setTo(e.target.value);
            }}
            className="h-10"
            aria-invalid={!!errors.from}
          />
        </FormField>
        <FormField label="Đến ngày" htmlFor="to" error={errors.to} hint={to && longDay(to)}>
          <Input id="to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-10" aria-invalid={!!errors.to} />
        </FormField>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium">Loại nghỉ</legend>
        {REQUEST_TYPES.map((t) => (
          <label key={t} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:border-primary/50 has-focus-visible:ring-2 has-focus-visible:ring-ring", type === t && "border-primary bg-primary/5")}>
            <input type="radio" name="leaveType" value={t} checked={type === t} onChange={() => setType(t)} className="mt-1 accent-primary" />
            <span>
              <span className="font-medium">{DAY_OFF[t].label}</span>
              <span className="block text-xs text-muted-foreground">{DAY_OFF[t].hint}</span>
              {usage[t] && <span className="block text-xs font-medium tabular-nums">{usage[t]}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <FormField label={type === "UNPAID" ? "Lý do" : "Lý do (không bắt buộc)"} htmlFor="reason" error={errors.reason}>
        <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className="h-10" autoComplete="off" aria-invalid={!!errors.reason} />
      </FormField>
    </SheetForm>
  );
}

function DecideForm({ row, approve, onCancel, onDone }: { row: LeaveRow; approve: boolean; onCancel: () => void; onDone: (text: string) => void }) {
  const [reply, setReply] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const r = await decideRequest(row.id, approve, reply, warnings.length > 0);
      if (r.ok) return onDone(r.message);
      if ("warnings" in r) return setWarnings(r.warnings);
      setError(r.fieldErrors?.reply ?? r.error);
    });

  return (
    <form
      noValidate
      className="contents"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {approve ? "Duyệt cho" : "Không duyệt đơn của"} {row.name}
          {approve && " nghỉ"}?
        </DialogTitle>
        <DialogDescription>
          {DAY_OFF[row.type].label}, {daysOf(row)}
        </DialogDescription>
      </DialogHeader>
      <FormField label={approve ? "Lời nhắn (không bắt buộc)" : "Lý do không duyệt"} htmlFor="reply" error={error ?? undefined}>
        <Input id="reply" value={reply} onChange={(e) => setReply(e.target.value)} className="h-10" autoComplete="off" />
      </FormField>
      {warnings.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {warnings.map((w) => (
            <li key={w} className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}
            </li>
          ))}
        </ul>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Đóng
        </Button>
        <Button type="submit" variant={approve ? "default" : "destructive"} disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          {!approve ? "Không duyệt" : warnings.length ? "Vẫn duyệt" : "Duyệt"}
        </Button>
      </DialogFooter>
    </form>
  );
}
