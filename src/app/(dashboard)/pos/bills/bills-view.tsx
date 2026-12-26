"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, Printer, Search } from "lucide-react";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePagination } from "@/hooks/use-pagination";
import { OVERTIME_LABEL, PAYMENT_LABEL } from "@/lib/billing";
import { addDays, longDay, vnTime } from "@/lib/dates";
import { formatPhone, vnd } from "@/lib/format";
import { shortBranch } from "@/lib/schedule";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { askCancel, cancelBill, refuseCancel } from "../actions";
import type { BillRow } from "../types";

type Props = { header: React.ReactNode; bills: BillRow[]; date: string; today: string; branchQuery: string; showBranch: boolean; ownOnly: boolean; /** Mở sẵn phiếu này */ wanted: string | null; /** Thu ngân không thấy tổng tiền, để đếm quầy cho thật */ seesTotals: boolean };

const sum = (bills: BillRow[], pick: (b: BillRow) => number) => bills.reduce((n, b) => n + pick(b), 0);
const staffOf = (b: BillRow) => [...new Set(b.lines.flatMap((l) => l.staff.map((s) => s.name)))].join(", ");
const time = (iso: string) => vnTime(new Date(iso));

export function BillsView({ header, bills, date, today, branchQuery, showBranch, ownOnly, wanted, seesTotals }: Props) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<BillRow | null>(() => bills.find((b) => b.id === wanted) ?? null);
  const [notice, setNotice] = useState<Notice>(null);

  const text = plainText(q);
  const shown = bills.filter((b) => plainText([b.code, b.customer?.name, b.customer?.phone, staffOf(b), b.transferRef, ...b.lines.map((l) => l.name)].join(" ")).includes(text));
  const { pageItems, paging } = usePagination(shown, { storageKey: "bills", filterKey: q, sizes: [10, 20, 50] });

  const paid = bills.filter((b) => b.status === "PAID");
  const tiles = ownOnly
    ? [
        { label: "Phiếu của bạn", value: String(paid.length) },
        { label: "Hoa hồng của bạn", value: vnd.format(sum(paid, (b) => b.lines.flatMap((l) => l.staff).reduce((n, s) => n + (s.commission ?? 0), 0))) },
      ]
    : !seesTotals
      ? [
          { label: "Số phiếu", value: String(paid.length) },
          { label: "Đã hủy", value: String(bills.length - paid.length) },
        ]
      : [
          { label: "Số phiếu", value: String(paid.length) },
          { label: "Doanh thu", value: vnd.format(sum(paid, (b) => b.total)) },
          { label: "Tiền mặt", value: vnd.format(sum(paid, (b) => (b.paymentMethod === "CASH" ? b.total : 0))) },
          { label: "Chuyển khoản", value: vnd.format(sum(paid, (b) => (b.paymentMethod === "TRANSFER" ? b.total : 0))), note: sum(paid, (b) => b.tip) ? `chưa gồm ${vnd.format(sum(paid, (b) => b.tip))} tip` : undefined },
      ];
  const go = (d: string) => router.push(`/pos/bills?date=${d}${branchQuery}`);

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6 fit:h-[calc(100svh-3.5rem)]">
      {header}
      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />
      <dl className={cn("grid shrink-0 grid-cols-2 gap-3", tiles.length > 2 && "lg:grid-cols-4")}>
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border bg-card px-4 py-3 shadow-xs">
            <dt className="text-sm text-muted-foreground">{t.label}</dt>
            <dd className="text-xl font-semibold tabular-nums sm:text-2xl">{t.value}</dd>
            {t.note && <dd className="text-xs text-muted-foreground">{t.note}</dd>}
          </div>
        ))}
      </dl>

      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0 fit:min-h-80 fit:flex-1">
        <div className="flex shrink-0 flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="size-9" aria-label="Ngày trước" onClick={() => go(addDays(date, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <Input type="date" aria-label="Ngày" value={date} max={today} onChange={(e) => e.target.value && go(e.target.value)} className="h-9 flex-1 sm:w-40" />
            <Button variant="outline" size="icon" className="size-9" aria-label="Ngày sau" disabled={date >= today} onClick={() => go(addDays(date, 1))}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm số phiếu, khách, thợ, nội dung chuyển khoản…" aria-label="Tìm phiếu" className="h-9 pl-9" />
          </div>
        </div>

        {pageItems.length === 0 ? (
          <p className="flex flex-1 items-center justify-center py-16 font-medium">{q ? "Không tìm thấy phiếu nào" : `${longDay(date)} chưa có phiếu nào`}</p>
        ) : (
          <>
            <ul className="min-h-0 flex-1 divide-y overflow-y-auto [scrollbar-width:thin]">
              {pageItems.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => setOpen(b)} className={cn("flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-muted/50", b.status === "CANCELLED" && "opacity-60")}>
                    <div className="w-12 shrink-0 sm:w-24">
                      <p className="font-medium tabular-nums">#{b.code.slice(7)}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">{time(b.createdAt)}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{b.lines.map((l) => (l.quantity > 1 ? `${l.name} x${l.quantity}` : l.name)).join(", ")}</p>
                      <p className="truncate text-xs text-muted-foreground">{[staffOf(b), b.customer?.name, showBranch && shortBranch(b.branchName)].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={cn("font-semibold tabular-nums", b.status === "CANCELLED" && "line-through")}>{vnd.format(b.total)}</p>
                      <p className="text-xs text-muted-foreground">{b.status === "CANCELLED" ? <span className="font-medium text-red-700">Đã hủy</span> : PAYMENT_LABEL[b.paymentMethod]}</p>
                      {ownOnly && b.status === "PAID" && b.mine !== null && <p className="text-xs font-medium text-emerald-800 tabular-nums">Bạn được {vnd.format(b.mine)}</p>}
                      {b.status === "PAID" && b.overtime === "PENDING" && <p className="text-xs font-medium text-amber-800">Chờ duyệt ngoài giờ</p>}
                      {b.status === "PAID" && b.ask && b.ask.refused === null && <p className="text-xs font-medium text-red-700">Báo sai, chờ xử lý</p>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            <PaginationBar {...paging} unit="phiếu" />
          </>
        )}
      </Card>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
          {open && (
            <BillDetail
              key={open.id}
              bill={open}
              onDone={(message) => {
                setOpen(null);
                setNotice({ tone: "success", text: message });
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

const STEPS = {
  cancel: { label: "Lý do hủy phiếu", hint: "Phiếu vẫn được giữ trong danh sách, sản phẩm được trả lại kho.", button: "Xác nhận hủy phiếu", run: cancelBill },
  refuse: { label: "Lý do không hủy", hint: "Người báo sẽ đọc được.", button: "Giữ phiếu", run: refuseCancel },
  ask: { label: "Sai ở đâu", hint: "Ví dụ: khách trả tiền mặt nhưng bấm nhầm chuyển khoản. Quản lý xem rồi hủy.", button: "Gửi quản lý", run: askCancel },
};

function BillDetail({ bill: b, onDone }: { bill: BillRow; onDone: (message: string) => void }) {
  const [asking, setAsking] = useState<keyof typeof STEPS | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const waiting = b.status === "PAID" && b.ask?.refused === null;
  const step = asking && STEPS[asking];
  const start = (kind: keyof typeof STEPS) => {
    setError(null);
    setReason(kind === "cancel" && waiting ? b.ask!.reason : "");
    setAsking(kind);
  };
  const send = () =>
    step &&
    startTransition(async () => {
      const r = await step.run(b.id, reason);
      if (r.ok) onDone(r.message);
      else setError(r.error);
    });

  const facts: [string, React.ReactNode][] = [
    ["Khách", b.customer ? `${b.customer.name} · ${formatPhone(b.customer.phone)}` : "Khách lẻ"],
    ["Bắt đầu làm", time(b.startedAt)],
    ["Lập phiếu", `${time(b.createdAt)} · ${b.createdBy}`],
    ...(b.transferRef ? ([["Nội dung chuyển khoản", b.transferRef]] as [string, string][]) : []),
    ...(b.overtime ? ([["Ngoài giờ", [OVERTIME_LABEL[b.overtime], b.overtimeNote].filter(Boolean).join(": ")]] as [string, string][]) : []),
    ...(b.note ? ([["Ghi chú", b.note]] as [string, string][]) : []),
  ];

  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="border-b p-5">
        <SheetTitle className="text-lg">Phiếu {b.code}</SheetTitle>
        <SheetDescription>{b.branchName}</SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
        {b.status === "CANCELLED" && (
          <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-900">
            <b>Đã hủy</b> bởi {b.cancelledBy}. Lý do: {b.cancelReason}
          </p>
        )}
        {b.status === "PAID" && b.ask && (
          <div className={cn("rounded-lg border p-3", waiting ? "border-amber-300 bg-amber-50 text-amber-900" : "bg-muted")}>
            <p>
              <b>{b.ask.by} báo phiếu sai:</b> {b.ask.reason}
            </p>
            <p className="mt-1">{waiting ? "Đang chờ quản lý hoặc Admin xử lý." : `Không hủy: ${b.ask.refused}`}</p>
          </div>
        )}
        <ul className="divide-y rounded-lg border">
          {b.lines.map((l) => (
            <li key={l.id} className="p-3">
              <div className="flex justify-between gap-3 font-medium">
                <span>
                  {l.name}
                  {l.quantity > 1 && ` x${l.quantity}`}
                </span>
                <span className="tabular-nums">{vnd.format(l.unitPrice * l.quantity)}</span>
              </div>
              {l.levelExtra > 0 && <p className="text-xs text-muted-foreground">Gồm {vnd.format(l.levelExtra)} chọn thợ giỏi</p>}
              {l.staff.map((s) => (
                <div key={s.name} className="flex justify-between gap-3 text-xs text-muted-foreground">
                  <span>{s.name}</span>
                  {s.commission !== null && <span className="tabular-nums">hoa hồng {s.rate}%, {vnd.format(s.commission)}</span>}
                </div>
              ))}
            </li>
          ))}
        </ul>
        <dl className="space-y-1 tabular-nums">
          {b.discount > 0 && <Row label={`Giảm giá (${b.discountReason})`} value={`-${vnd.format(b.discount)}`} />}
          <Row label={`Tổng, ${PAYMENT_LABEL[b.paymentMethod].toLowerCase()}`} value={vnd.format(b.total)} strong />
          {b.tip > 0 && <Row label={`Tip cho ${b.tipName} (${b.tipPaid ? "đã trả thợ" : "chưa trả thợ"})`} value={vnd.format(b.tip)} />}
        </dl>
        <dl className="space-y-1 border-t pt-4">
          {facts.map(([label, value]) => (
            <Row key={label} label={label} value={value} />
          ))}
        </dl>
        {step && (
          <FormField label={step.label} htmlFor="reason" hint={step.hint}>
            <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className="h-9" autoFocus />
          </FormField>
        )}
        {error && (
          <p role="alert" className="flex gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-red-900">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t bg-muted/30 p-4">
        {step ? (
          <>
            <Button variant="outline" disabled={pending} onClick={() => setAsking(null)}>
              Quay lại
            </Button>
            <Button variant={asking === "cancel" ? "destructive" : "default"} disabled={pending} onClick={send}>
              {pending && <Loader2 className="size-4 animate-spin" />} {step.button}
            </Button>
          </>
        ) : (
          <>
            {b.canCancel && (
              <Button variant="outline" onClick={() => start("cancel")}>
                Hủy phiếu
              </Button>
            )}
            {b.canCancel && waiting && (
              <Button variant="outline" onClick={() => start("refuse")}>
                Giữ phiếu
              </Button>
            )}
            {b.canAsk && (
              <Button variant="outline" onClick={() => start("ask")}>
                Báo phiếu sai
              </Button>
            )}
            <Button nativeButton={false} render={<Link href={`/receipt/${b.id}?print=1`} target="_blank" prefetch={false} />}>
              <Printer className="size-4" /> In phiếu
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong ? "text-base font-semibold" : "text-muted-foreground")}>
      <dt>{label}</dt>
      <dd className={cn("text-right", !strong && "text-foreground")}>{value}</dd>
    </div>
  );
}
