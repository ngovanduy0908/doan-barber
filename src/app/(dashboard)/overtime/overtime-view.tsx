"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Check, Loader2, X } from "lucide-react";
import { MonthSwitch } from "@/components/dashboard/month-switch";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { AutoRefresh } from "@/components/overview/auto-refresh";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { usePagination } from "@/hooks/use-pagination";
import { OVERTIME_BADGE, OVERTIME_LABEL } from "@/lib/billing";
import { vnd } from "@/lib/format";
import { shortBranch } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { decideOvertime } from "./actions";
import type { OvertimeRow } from "./types";

type Props = { month: string; isCurrent: boolean; locked: boolean; from: string; pending: OvertimeRow[]; decided: OvertimeRow[]; own: number; showBranch: boolean };

export function OvertimeView({ month, isCurrent, locked, from, pending, decided, own, showBranch }: Props) {
  const [notice, setNotice] = useState<Notice>(null);
  const [refusing, setRefusing] = useState<OvertimeRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const { pageItems, paging } = usePagination(decided, { storageKey: "overtime", filterKey: "", sizes: [10, 20, 50] });

  const approve = (r: OvertimeRow) => {
    setBusy(r.id);
    startTransition(async () => {
      const x = await decideOvertime({ id: r.id, seen: r.status, approve: true, note: "" });
      setNotice(x.ok ? { tone: "success", text: x.message } : { tone: "error", text: x.error });
      setBusy(null);
    });
  };
  const approveButton = (r: OvertimeRow, className: string) => (
    <Button className={className} variant={r.status === "PENDING" ? "default" : "outline"} disabled={busy === r.id} onClick={() => approve(r)}>
      {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Duyệt
    </Button>
  );

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <AutoRefresh />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Duyệt ngoài giờ</h1>
        <p className="text-muted-foreground">Phiếu không theo số thứ tự, thợ tự khai bắt đầu làm từ {from}. Chưa duyệt thì tính hoa hồng mức thường.</p>
      </div>
      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      <section className="space-y-3">
        <h2 className="font-semibold">
          Chờ duyệt <span className="text-muted-foreground tabular-nums">({pending.length})</span>
        </h2>
        {own > 0 && <p className="text-sm text-muted-foreground">Bạn có {own} phiếu ngoài giờ của mình đang chờ Admin duyệt.</p>}
        {pending.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">Không có phiếu nào chờ duyệt.</p>
        ) : (
          <ul className="space-y-3">
            {pending.map((r) => (
              <li key={r.id}>
                <Card className="gap-3 p-4 md:flex-row md:items-center md:gap-6">
                  <Info row={r} branch={showBranch} />
                  <div className="flex gap-2">
                    {approveButton(r, "h-10 flex-1")}
                    <Button variant="outline" className="h-10 flex-1" disabled={busy === r.id} onClick={() => setRefusing(r)}>
                      <X className="size-4" /> Không duyệt
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Đã xử lý</h2>
          <MonthSwitch month={month} isCurrent={isCurrent} path="/overtime" />
        </div>
        {locked && <p className="text-sm text-muted-foreground">Tháng này đã chốt lương nên không đổi được nữa.</p>}
        {decided.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">Tháng này chưa xử lý phiếu nào.</p>
        ) : (
          <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0">
            <ul className="divide-y">
              {pageItems.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
                  <Info row={r} branch={showBranch} />
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", OVERTIME_BADGE[r.status])}>{OVERTIME_LABEL[r.status]}</span>
                  {!locked &&
                    (r.status === "REJECTED" ? (
                      approveButton(r, "h-9")
                    ) : (
                      <Button variant="outline" className="h-9" onClick={() => setRefusing(r)}>
                        Bỏ duyệt
                      </Button>
                    ))}
                </li>
              ))}
            </ul>
            <PaginationBar {...paging} unit="phiếu" />
          </Card>
        )}
      </section>

      <Dialog open={!!refusing} onOpenChange={(o) => !o && setRefusing(null)}>
        <DialogContent className="sm:max-w-md">
          {refusing && (
            <RefuseForm
              key={refusing.id}
              row={refusing}
              onCancel={() => setRefusing(null)}
              onDone={(text) => {
                setRefusing(null);
                setNotice({ tone: "success", text });
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Info({ row: r, branch }: { row: OvertimeRow; branch: boolean }) {
  return (
    <div className="min-w-0 flex-1 basis-full space-y-1 md:basis-64">
      <p className="font-medium break-words">
        {r.createdBy} <span className="font-normal text-muted-foreground tabular-nums">· {[r.day, `phiếu #${r.code.slice(7)}`, branch && shortBranch(r.branch)].filter(Boolean).join(" · ")}</span>
      </p>
      <p className="break-words">
        {r.work}, <span className="tabular-nums">{vnd.format(r.total)}</span>
      </p>
      <p className="text-sm text-muted-foreground tabular-nums">
        Khai bắt đầu {r.startedAt}, lên phiếu {r.createdAt}
      </p>
      {r.staff.map((s) => (
        <p key={s.name} className="text-sm tabular-nums">
          {s.name}: {s.regular === s.overtime ? vnd.format(s.regular) : <>thường {vnd.format(s.regular)}, ngoài giờ <b className="font-semibold">{vnd.format(s.overtime)}</b></>}
        </p>
      ))}
      {r.flag && (
        <p className="flex gap-1.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {r.flag}
        </p>
      )}
      {r.decided && (
        <p className="text-sm break-words text-muted-foreground">
          {r.decided}
          {r.note && `: ${r.note}`}
        </p>
      )}
    </div>
  );
}

function RefuseForm({ row, onCancel, onDone }: { row: OvertimeRow; onCancel: () => void; onDone: (text: string) => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const x = await decideOvertime({ id: row.id, seen: row.status, approve: false, note });
          if (x.ok) onDone(x.message);
          else setError(x.error);
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>Không duyệt phiếu #{row.code.slice(7)}?</DialogTitle>
        <DialogDescription>
          {row.createdBy}, {row.day}. Phiếu giữ hoa hồng mức thường.
        </DialogDescription>
      </DialogHeader>
      <FormField label="Lý do" htmlFor="note" error={error ?? undefined} hint="Thợ đọc được lý do này.">
        <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Khách ngồi ghế từ 19:40" maxLength={200} className="h-10" autoComplete="off" aria-invalid={!!error} />
      </FormField>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          Quay lại
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />} Không duyệt
        </Button>
      </DialogFooter>
    </form>
  );
}
