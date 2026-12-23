"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, UserRound } from "lucide-react";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import type { Paging } from "@/hooks/use-pagination";
import { diffDays } from "@/lib/dates";
import { formatPhone, vnd } from "@/lib/format";
import { shortBranch } from "@/lib/schedule";
import { getVisits, saveCustomer, type Visit } from "./actions";

export type CustomerRow = { id: string; fullName: string; phone: string | null; note: string | null; lastVisit: string | null; visits: number; spent: number };
type Props = { customers: CustomerRow[]; q: string; today: string; page: Omit<Paging, "onPageChange" | "onSizeChange"> };

const showDate = (d: string) => d.split("-").reverse().join("/");
const ago = (days: number) => (days <= 0 ? "Hôm nay" : days === 1 ? "Hôm qua" : `${days} ngày trước`);

export function CustomersView({ customers, q, today, page }: Props) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const [panel, setPanel] = useState<{ customer: CustomerRow | null } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const go = (next: { q?: string; page?: number; size?: number }) => {
    const p = new URLSearchParams();
    const query = next.q ?? q;
    if (query) p.set("q", query);
    p.set("size", String(next.size ?? page.size));
    p.set("page", String(next.page ?? 1));
    router.replace(`/customers?${p}`, { scroll: false });
  };
  // Ngừng gõ một chút mới tìm
  useEffect(() => {
    if (text.trim() === q) return;
    const timer = setTimeout(() => go({ q: text.trim() }), 350);
    return () => clearTimeout(timer);
  });

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6 fit:h-[calc(100svh-3.5rem)]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Khách hàng</h1>
          <p className="text-muted-foreground">Khách để lại số điện thoại khi lên phiếu sẽ tự có ở đây.</p>
        </div>
        <Button onClick={() => setPanel({ customer: null })} className="h-10 gap-2 px-4">
          <Plus className="size-4" /> Thêm khách
        </Button>
      </div>
      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0 fit:min-h-80 fit:flex-1">
        <div className="relative shrink-0 border-b p-3">
          <Search className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Tìm tên hoặc số điện thoại…" aria-label="Tìm khách hàng" className="h-9 pl-9" />
        </div>
        {customers.length === 0 ? (
          <p className="flex flex-1 items-center justify-center py-16 font-medium">{q ? "Không tìm thấy khách nào" : "Chưa có khách nào"}</p>
        ) : (
          <>
            <ul className="min-h-0 flex-1 divide-y overflow-y-auto [scrollbar-width:thin]">
              {customers.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setPanel({ customer: c })} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 text-left hover:bg-muted/50 md:grid-cols-[minmax(0,1fr)_9rem_9rem_9rem]">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.fullName}</p>
                      <p className="truncate text-sm text-muted-foreground tabular-nums">{[formatPhone(c.phone), c.note].filter(Boolean).join(" · ")}</p>
                    </div>
                    <p className="hidden text-sm tabular-nums md:block">{c.visits} lần đến</p>
                    <p className="hidden text-right text-sm font-medium tabular-nums md:block">{vnd.format(c.spent)}</p>
                    <div className="text-right text-sm">
                      <p>{c.lastVisit ? ago(diffDays(c.lastVisit, today)) : "Chưa đến"}</p>
                      <p className="text-xs text-muted-foreground tabular-nums md:hidden">{c.visits} lần đến</p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            <PaginationBar {...page} unit="khách" onPageChange={(p) => go({ page: p })} onSizeChange={(size) => go({ size })} />
          </>
        )}
      </Card>

      <Sheet open={!!panel} onOpenChange={(o) => !o && setPanel(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-lg">
          {panel && (
            <CustomerForm
              key={panel.customer?.id ?? "new"}
              customer={panel.customer}
              onCancel={() => setPanel(null)}
              onDone={(message) => {
                setPanel(null);
                setNotice({ tone: "success", text: message });
              }}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function CustomerForm({ customer: c, onCancel, onDone }: { customer: CustomerRow | null; onCancel: () => void; onDone: (message: string) => void }) {
  const [fullName, setFullName] = useState(c?.fullName ?? "");
  const [phone, setPhone] = useState(formatPhone(c?.phone));
  const [note, setNote] = useState(c?.note ?? "");
  const [visits, setVisits] = useState<Visit[] | "error" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = c?.id ?? null;

  useEffect(() => {
    if (!id) return;
    let alive = true;
    getVisits(id).then(
      (rows) => alive && setVisits(rows),
      () => alive && setVisits("error"),
    );
    return () => {
      alive = false;
    };
  }, [id]);

  const submit = () => {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await saveCustomer(id, { fullName, phone, note });
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  };

  return (
    <SheetForm
      icon={UserRound}
      title={c?.fullName ?? "Thêm khách"}
      subtitle={c ? `${c.visits} lần đến · đã chi ${vnd.format(c.spent)}` : "Điền thông tin bên dưới"}
      error={serverError}
      pending={pending}
      submitLabel="Lưu khách"
      onCancel={onCancel}
      onSubmit={submit}
    >
      <FormField label="Tên khách" htmlFor="fullName" error={errors.fullName} required>
        <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} className="h-9" aria-invalid={!!errors.fullName} />
      </FormField>
      <FormField label="Số điện thoại" htmlFor="phone" error={errors.phone} required>
        <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-9" aria-invalid={!!errors.phone} />
      </FormField>
      <FormField label="Ghi chú" htmlFor="note" error={errors.note} hint="Kiểu tóc quen, thợ quen… Hiện ra khi lên phiếu cho khách.">
        <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} className="h-9" />
      </FormField>
      {c && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium">Các lần đến gần đây</h3>
          {visits === null ? (
            <p className="text-sm text-muted-foreground">Đang tải…</p>
          ) : visits === "error" ? (
            <p className="text-sm text-destructive">Chưa tải được lịch sử.</p>
          ) : visits.length === 0 ? (
            <p className="text-sm text-muted-foreground">Chưa có phiếu nào.</p>
          ) : (
            <ul className="divide-y rounded-lg border text-sm">
              {visits.map((v) => (
                <li key={v.id} className="flex justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <p>{v.work}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {showDate(v.date)} · {shortBranch(v.branch)}
                    </p>
                  </div>
                  <p className="shrink-0 font-medium tabular-nums">{vnd.format(v.total)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </SheetForm>
  );
}
