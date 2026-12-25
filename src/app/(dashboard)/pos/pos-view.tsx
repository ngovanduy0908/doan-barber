"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, Minus, Plus, Printer, Search, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { SimpleSelect } from "@/components/ui/simple-select";
import type { PaymentMethod, ServiceCategory } from "@/generated/prisma/enums";
import { canHaveHelper, canPerform, extraFor, PAYMENT_LABEL, transferRefOf } from "@/lib/billing";
import { SERVICE_CATEGORY } from "@/lib/catalog";
import { dayMonth, vnTime } from "@/lib/dates";
import { vnd } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/labels";
import { normalizePhone } from "@/lib/phone";
import type { RosterPerson } from "@/lib/pos-access";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import type { BankAccount } from "@/lib/vietqr";
import { createBill, lookupCustomer } from "./actions";
import { TransferQr } from "./qr-code";
import type { CustomerHint, PosProduct, PosService, ServingTicket } from "./types";

const NONE = "none";
// crypto.randomUUID chỉ có trên https, còn mở web qua mạng nội bộ (http) thì không
function newKey() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-");
}
type ServiceLine = { key: string; kind: "SERVICE"; item: PosService; staffId: string; helperId: string | null; asked: boolean; price: number | null };
type ProductLine = { key: string; kind: "PRODUCT"; item: PosProduct; staffId: string | null; quantity: number };
type Line = ServiceLine | ProductLine;

type Props = {
  header: React.ReactNode;
  branchId: string;
  selfId: string | null;
  canDiscount: boolean;
  /** Thợ không sửa được giờ bắt đầu lấy từ số thứ tự */
  lockStart: boolean;
  roster: RosterPerson[];
  services: PosService[];
  products: PosProduct[];
  bank: BankAccount | null;
  multiBranch: boolean;
  serving: ServingTicket[];
  /** Số thứ tự được mở từ trang Hàng chờ */
  wantedTicket: string | null;
};
type Done = { id: string; code: string; total: number; overtime: boolean; ticket: number | null };

export function PosView({ header, wantedTicket, ...props }: Props) {
  const router = useRouter();
  const ticket = props.serving.find((t) => t.id === wantedTicket) ?? null;
  const branchQuery = props.multiBranch ? `?branch=${props.branchId}` : "";
  const [done, setDone] = useState<Done | null>(null);
  const [round, setRound] = useState(0); // đổi số là làm trống phiếu
  // Next giữ lại trang vừa rời đi: bỏ màn hình "Đã lưu" để lần sau mở số khác không thấy phiếu cũ
  useEffect(() => () => setDone(null), []);
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6 fit:h-[calc(100svh-3.5rem)]">
      {header}
      {done ? (
        <Card className="items-center gap-4 px-6 py-14 text-center">
          <CheckCircle2 className="size-12 text-emerald-600" />
          <div role="status">
            <p className="text-lg font-semibold">Đã lưu phiếu {done.code}</p>
            <p className="text-3xl font-semibold tabular-nums">{vnd.format(done.total)}</p>
            {done.ticket && <p className="text-muted-foreground">Số {done.ticket} đã xong</p>}
            {done.overtime && <p className="mt-2 text-sm text-amber-900">Phiếu ngoài giờ, đang chờ quản lý hoặc Admin duyệt. Tạm tính hoa hồng mức thường.</p>}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" className="h-11 px-5" nativeButton={false} render={<Link href={`/receipt/${done.id}?print=1`} target="_blank" prefetch={false} />}>
              <Printer className="size-4" /> In phiếu
            </Button>
            {done.ticket && (
              <Button className="h-11 px-5" nativeButton={false} render={<Link href={`/queue${branchQuery}`} />}>
                Về hàng chờ
              </Button>
            )}
            <Button
              variant={done.ticket ? "outline" : "default"}
              className="h-11 px-5"
              onClick={() => {
                if (wantedTicket) router.replace(`/pos${branchQuery}`);
                setDone(null);
                setRound(round + 1);
              }}
            >
              <Plus className="size-4" /> Phiếu mới
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {wantedTicket && !ticket && round === 0 && (
            <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Số thứ tự này đã thanh toán, đã trả về hàng chờ, hoặc là khách của thợ khác. Phiếu dưới đây là phiếu mới, không gắn với số nào.</p>
          )}
          <Ticket key={`${round}-${ticket?.id}`} {...props} ticket={ticket} onDone={setDone} />
        </>
      )}
    </div>
  );
}

function Ticket({ branchId, selfId, canDiscount, lockStart, roster, services, products, bank, multiBranch, serving, ticket, onDone }: Omit<Props, "header" | "wantedTicket"> & { ticket: ServingTicket | null; onDone: (d: Done) => void }) {
  const [clientKey] = useState(newKey);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<ServiceCategory | "all" | "products">("all");
  const [worker, setWorker] = useState(ticket ? (roster.some((p) => p.id === ticket.staffId) ? ticket.staffId! : "") : (selfId ?? ""));
  const [lines, setLines] = useState<Line[]>([]);
  const [startTime, setStartTime] = useState<string | null>(ticket?.startTime ?? null); // null = tự tính theo thời gian dịch vụ
  const [phone, setPhone] = useState(ticket?.phone ?? "");
  const [customerName, setCustomerName] = useState(ticket?.name ?? "");
  const [hint, setHint] = useState<{ phone: string; customer: CustomerHint | null } | null>(null);
  const [discount, setDiscount] = useState<number | null>(null);
  const [discountReason, setDiscountReason] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [tip, setTip] = useState<number | null>(null);
  const [tipUserId, setTipUserId] = useState("");
  const [received, setReceived] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const cart = useRef<HTMLDivElement>(null);

  const person = (id: string | null) => roster.find((p) => p.id === id);
  const personOption = (p: RosterPerson) => ({ value: p.id, label: `${p.name}${p.position ? ` · ${POSITION_LABEL[p.position]}` : ""}${p.level ? ` bậc ${p.level}` : ""}` });

  // ───── Tính tiền (server tính lại y hệt) ─────
  const extraOf = (l: ServiceLine) => extraFor(l.item.levelExtras, person(l.staffId), l.asked);
  const minPrice = (l: ServiceLine) => l.item.price + extraOf(l);
  const amountOf = (l: Line) => (l.kind === "PRODUCT" ? l.item.price * l.quantity : l.item.isPriceFrom ? (l.price ?? minPrice(l)) : minPrice(l));
  const subtotal = lines.reduce((sum, l) => sum + amountOf(l), 0);
  const total = Math.max(0, subtotal - (discount ?? 0));
  const tipAmount = method === "TRANSFER" ? (tip ?? 0) : 0;
  const people = [...new Set(lines.flatMap((l) => (l.kind === "SERVICE" ? [l.staffId, l.helperId] : [l.staffId])).filter((x): x is string => !!x))];
  const tipTo = people.includes(tipUserId) ? tipUserId : (people[0] ?? "");
  const minutes = lines.reduce((sum, l) => sum + (l.kind === "SERVICE" ? l.item.durationMinutes : 0), 0);

  // ───── Khách quen ─────
  const cleanPhone = normalizePhone(phone);
  useEffect(() => {
    if (!cleanPhone) return;
    let alive = true;
    lookupCustomer(cleanPhone).then(
      (customer) => alive && setHint({ phone: cleanPhone, customer }),
      () => {}, // tra không được thì vẫn lên phiếu bình thường
    );
    return () => {
      alive = false;
    };
  }, [cleanPhone]);
  const known = cleanPhone && hint?.phone === cleanPhone ? hint : null;

  // ───── Thêm, sửa dòng ─────
  const update = (key: string, patch: Partial<ServiceLine> | Partial<ProductLine>) => setLines((all) => all.map((l) => (l.key === key ? ({ ...l, ...patch } as Line) : l)));
  const addService = (s: PosService) => {
    const main = person(worker);
    const staffId = main && canPerform(s.commissions, main.position) ? main.id : "";
    setLines((all) => [...all, { key: newKey(), kind: "SERVICE", item: s, staffId, helperId: null, asked: !!ticket?.asked && staffId === ticket.staffId, price: null }]);
  };
  const addProduct = (p: PosProduct) =>
    setLines((all) => {
      const same = all.find((l) => l.kind === "PRODUCT" && l.item.id === p.id) as ProductLine | undefined;
      if (same) return all.map((l) => (l === same ? { ...same, quantity: Math.min(same.quantity + 1, p.stock) } : l));
      return [...all, { key: newKey(), kind: "PRODUCT", item: p, staffId: worker || null, quantity: 1 }];
    });

  function submit() {
    setErrors({});
    const missing = lines.find((l) => l.kind === "SERVICE" && !l.staffId);
    if (missing) return setServerError(`Chọn thợ làm ${missing.item.name}.`);
    setServerError(null);
    startTransition(async () => {
      const now = new Date();
      const today = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
      const guess = new Date(now.getTime() - minutes * 60_000);
      const r = await createBill({
        clientKey,
        branchId,
        ticketId: ticket?.id ?? null,
        startTime: startTime ?? (today(guess) === today(now) ? vnTime(guess) : "00:00"),
        phone,
        // Tên lấy từ số thứ tự mà không có số điện thoại thì chỉ để gọi khách, không lưu thành khách hàng
        customerName: known?.customer || (!phone.trim() && customerName === ticket?.name) ? "" : customerName,
        lines: lines.map((l) =>
          l.kind === "SERVICE"
            ? { kind: l.kind, id: l.item.id, staffId: l.staffId, helperId: l.helperId, asked: l.asked, price: l.item.isPriceFrom ? l.price : null }
            : { kind: l.kind, id: l.item.id, staffId: l.staffId, quantity: l.quantity },
        ),
        discount: discount ?? 0,
        discountReason,
        paymentMethod: method,
        tip: tipAmount,
        tipUserId: tipAmount ? tipTo : null,
        note,
        expectedTotal: total,
      });
      if (r.ok) return onDone({ ...r, ticket: ticket?.number ?? null });
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  }

  const match = (name: string) => plainText(name).includes(plainText(q.trim()));
  const shownServices = group === "products" ? [] : services.filter((s) => (group === "all" || s.category === group) && match(s.name));
  const shownProducts = group === "all" || group === "products" ? products.filter((p) => match(p.name)) : [];
  const groups = [
    { key: "all" as const, label: "Tất cả" },
    ...(Object.keys(SERVICE_CATEGORY) as ServiceCategory[]).filter((c) => services.some((s) => s.category === c)).map((c) => ({ key: c, label: SERVICE_CATEGORY[c].label })),
    { key: "products" as const, label: "Sản phẩm" },
  ];

  return (
    <div className="grid min-h-0 flex-1 gap-4 pb-20 md:pb-0 md:grid-cols-[minmax(0,1fr)_23rem] xl:grid-cols-[minmax(0,1fr)_27rem]">
      {/* Bảng chọn */}
      <Card className="min-h-0 gap-0 overflow-hidden p-0">
        <div className="shrink-0 space-y-3 border-b p-3">
          <div className="grid gap-2 lg:grid-cols-2">
            <SimpleSelect value={worker} onValueChange={setWorker} placeholder={roster.length ? "Chọn thợ làm" : "Hôm nay chưa có ai có ca"} className="h-10" options={roster.map(personOption)} />
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm dịch vụ, sản phẩm…" aria-label="Tìm dịch vụ, sản phẩm" className="h-10 pl-9" />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {groups.map((g) => (
              <button
                key={g.key}
                type="button"
                aria-pressed={group === g.key}
                onClick={() => setGroup(g.key)}
                className={cn("rounded-full border px-3 py-1.5 text-sm", group === g.key ? "border-primary bg-primary/15 font-medium" : "hover:border-primary/50")}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto p-3 [scrollbar-width:thin] lg:grid-cols-3">
          {shownServices.map((s) => (
            <Tile key={s.id} name={s.name} price={`${s.isPriceFrom ? "từ " : ""}${vnd.format(s.price)}`} sub={`${s.durationMinutes} phút`} bar={SERVICE_CATEGORY[s.category].bar} onClick={() => addService(s)} />
          ))}
          {shownProducts.map((p) => (
            <Tile key={p.id} name={p.name} price={vnd.format(p.price)} sub={p.stock > 0 ? `Còn ${p.stock}` : "Hết hàng trong kho"} bar="bg-violet-500" disabled={p.stock <= 0} onClick={() => addProduct(p)} />
          ))}
          {shownServices.length + shownProducts.length === 0 && <p className="col-span-full py-10 text-center text-muted-foreground">Không tìm thấy</p>}
        </div>
      </Card>

      {/* Phiếu */}
      <Card ref={cart} className="min-h-0 scroll-mt-16 gap-0 overflow-hidden p-0">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 [scrollbar-width:thin]">
          {ticket ? (
            <div className="flex items-center gap-3 rounded-lg bg-primary/15 p-3">
              <span className="text-3xl font-semibold tabular-nums">{ticket.number}</span>
              <div className="min-w-0 text-sm">
                <p className="truncate font-medium">{ticket.name ?? "Khách"}</p>
                <p className="truncate text-muted-foreground">
                  {ticket.staffName} làm từ {ticket.startTime}
                </p>
              </div>
            </div>
          ) : (
            serving.length > 0 &&
            lines.length === 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">Khách đang làm, bấm để thanh toán</p>
                <div className="flex flex-wrap gap-1.5">
                  {serving.map((t) => (
                    <Link
                      key={t.id}
                      href={`/pos?${multiBranch ? `branch=${branchId}&` : ""}ticket=${t.id}`}
                      className="rounded-lg border px-3 py-2 text-sm hover:border-primary"
                    >
                      <b className="tabular-nums">Số {t.number}</b> · {t.name ?? t.staffName}
                    </Link>
                  ))}
                </div>
              </div>
            )
          )}
          {lines.length === 0 ? (
            <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">Bấm vào dịch vụ để thêm vào phiếu</p>
          ) : (
            <ul className="space-y-2">
              {lines.map((l) => (
                <li key={l.key} className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{l.item.name}</p>
                    <div className="flex items-center gap-1">
                      <span className="font-semibold tabular-nums">{vnd.format(amountOf(l))}</span>
                      <Button variant="ghost" size="icon" className="size-7" aria-label={`Bỏ ${l.item.name}`} onClick={() => setLines(lines.filter((x) => x !== l))}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                  {l.kind === "SERVICE" ? (
                    <ServiceLineFields line={l} roster={roster} personOption={personOption} extra={extraOf(l)} minPrice={minPrice(l)} onChange={(patch) => update(l.key, patch)} />
                  ) : (
                    <div className="flex items-center gap-2">
                      <div className="flex items-center rounded-lg border">
                        <Button variant="ghost" size="icon" className="size-8" aria-label="Bớt một" disabled={l.quantity <= 1} onClick={() => update(l.key, { quantity: l.quantity - 1 })}>
                          <Minus className="size-4" />
                        </Button>
                        <span className="w-7 text-center text-sm tabular-nums">{l.quantity}</span>
                        <Button variant="ghost" size="icon" className="size-8" aria-label="Thêm một" disabled={l.quantity >= l.item.stock} onClick={() => update(l.key, { quantity: l.quantity + 1 })}>
                          <Plus className="size-4" />
                        </Button>
                      </div>
                      <div className="min-w-0 flex-1">
                        <SimpleSelect
                          value={l.staffId ?? NONE}
                          onValueChange={(v) => update(l.key, { staffId: v === NONE ? null : v })}
                          className="h-8"
                          options={[{ value: NONE, label: "Không ai tư vấn bán" }, ...roster.map((p) => ({ value: p.id, label: `${p.name} bán` }))]}
                        />
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Điện thoại khách" htmlFor="phone" error={errors.phone}>
              <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Không bắt buộc" className="h-9" aria-invalid={!!errors.phone} />
            </FormField>
            <FormField label="Tên khách" htmlFor="customerName" error={errors.customerName}>
              <Input id="customerName" value={known?.customer?.name ?? customerName} disabled={!!known?.customer} onChange={(e) => setCustomerName(e.target.value)} className="h-9" />
            </FormField>
          </div>
          {known && (
            <div className="flex gap-2 rounded-lg bg-muted p-3 text-sm">
              <UserRound className="mt-0.5 size-4 shrink-0" />
              {known.customer ? (
                <div>
                  <p>
                    <b>Khách quen</b>, đã đến {known.customer.visits} lần
                    {known.customer.lastVisit && `, gần nhất ${dayMonth(known.customer.lastVisit)}`}
                  </p>
                  {known.customer.lastWork && <p className="text-muted-foreground">Lần trước: {known.customer.lastWork}</p>}
                  {known.customer.note && <p className="text-muted-foreground">Ghi chú: {known.customer.note}</p>}
                </div>
              ) : (
                <p>Khách mới, sẽ được lưu cùng phiếu.</p>
              )}
            </div>
          )}

          {canDiscount && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Giảm giá" htmlFor="discount" error={errors.discount}>
                <NumberInput id="discount" value={discount} onChange={setDiscount} max={subtotal} placeholder="0" suffix="đ" aria-invalid={!!errors.discount} />
              </FormField>
              {!!discount && (
                <FormField label="Lý do giảm" htmlFor="discountReason" error={errors.discountReason}>
                  <Input id="discountReason" value={discountReason} onChange={(e) => setDiscountReason(e.target.value)} className="h-9" aria-invalid={!!errors.discountReason} />
                </FormField>
              )}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Khách trả bằng</p>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(PAYMENT_LABEL) as PaymentMethod[]).map((m) => (
                <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={cn("h-11 rounded-lg border font-medium", method === m ? "border-primary bg-primary/15" : "hover:border-primary/50")}>
                  {PAYMENT_LABEL[m]}
                </button>
              ))}
            </div>
          </div>

          {method === "CASH" ? (
            <FormField
              label="Khách đưa"
              htmlFor="received"
              hint={received !== null && total > 0 ? received >= total ? <b className="text-base text-foreground tabular-nums">Trả lại {vnd.format(received - total)}</b> : "Chưa đủ tiền" : "Điền để web tính tiền thừa."}
            >
              <NumberInput id="received" value={received} onChange={setReceived} suffix="đ" />
            </FormField>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Tip cho thợ" htmlFor="tip" error={errors.tip}>
                  <NumberInput id="tip" value={tip} onChange={setTip} max={5_000_000} placeholder="0" suffix="đ" aria-invalid={!!errors.tip} />
                </FormField>
                {tipAmount > 0 && (
                  <FormField label="Người nhận tip" htmlFor="tipUser">
                    <SimpleSelect id="tipUser" value={tipTo} onValueChange={setTipUserId} placeholder="Chọn thợ" className="h-9" options={people.flatMap((id) => (person(id) ? [{ value: id, label: person(id)!.name }] : []))} />
                  </FormField>
                )}
              </div>
              {!bank ? (
                <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Chưa có tài khoản công ty để tạo mã QR. Admin điền ở trang Cài đặt.</p>
              ) : total + tipAmount > 0 ? (
                <TransferQr bank={bank} amount={total + tipAmount} content={transferRefOf(clientKey)} />
              ) : null}
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Giờ bắt đầu làm" htmlFor="startTime" error={errors.startTime} hint={ticket && startTime === ticket.startTime ? "Lấy từ hàng chờ" : startTime ? undefined : "Để trống web tự tính"}>
              <Input id="startTime" type="time" disabled={lockStart && !!ticket} value={startTime ?? ""} onChange={(e) => setStartTime(e.target.value || null)} className="h-9" aria-invalid={!!errors.startTime} />
            </FormField>
            <FormField label="Ghi chú" htmlFor="note" error={errors.note}>
              <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} className="h-9" />
            </FormField>
          </div>
        </div>

        <div className="shrink-0 space-y-3 border-t bg-muted/30 p-4">
          {serverError && (
            <div role="alert" className="flex gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              <AlertCircle className="mt-0.5 size-4 shrink-0" /> {serverError}
            </div>
          )}
          <dl className="text-sm tabular-nums">
            {!!discount && <Sum label="Tạm tính" value={vnd.format(subtotal)} />}
            {!!discount && <Sum label="Giảm giá" value={`-${vnd.format(Math.min(discount, subtotal))}`} />}
            {tipAmount > 0 && <Sum label="Tip" value={vnd.format(tipAmount)} />}
            <div className="flex items-baseline justify-between">
              <dt className="font-medium">{tipAmount > 0 ? "Khách chuyển" : "Tổng cộng"}</dt>
              <dd className="text-2xl font-semibold">{vnd.format(total + tipAmount)}</dd>
            </div>
          </dl>
          <Button className="h-12 w-full text-base" disabled={pending || !lines.length} onClick={submit}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            {pending ? "Đang lưu…" : method === "TRANSFER" ? "Đã nhận chuyển khoản, lưu phiếu" : "Đã thu tiền, lưu phiếu"}
          </Button>
        </div>
      </Card>

      {/* Điện thoại: thanh tổng tiền luôn hiện, bấm để tới phiếu */}
      {lines.length > 0 && (
        <button
          type="button"
          onClick={() => cart.current?.scrollIntoView({ behavior: "smooth" })}
          className="fixed inset-x-4 bottom-4 z-20 flex h-14 items-center justify-between rounded-xl bg-stone-900 px-5 text-white shadow-lg md:hidden"
        >
          <span>Xem phiếu ({lines.length})</span>
          <span className="text-lg font-semibold tabular-nums">{vnd.format(total + tipAmount)}</span>
        </button>
      )}
    </div>
  );
}

function Sum({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Tile({ name, price, sub, bar, disabled, onClick }: { name: string; price: string; sub: string; bar: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex gap-2.5 rounded-lg border p-3 text-left transition-colors enabled:hover:border-primary enabled:active:bg-primary/10 disabled:opacity-50">
      <span className={cn("w-1 shrink-0 self-stretch rounded-full", bar)} />
      <span className="min-w-0">
        <span className="block font-medium">{name}</span>
        <span className="block font-semibold tabular-nums">{price}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
    </button>
  );
}

function ServiceLineFields({
  line,
  roster,
  personOption,
  extra,
  minPrice,
  onChange,
}: {
  line: ServiceLine;
  roster: RosterPerson[];
  personOption: (p: RosterPerson) => { value: string; label: string };
  extra: number;
  minPrice: number;
  onChange: (patch: Partial<ServiceLine>) => void;
}) {
  const { item: s } = line;
  const main = roster.find((p) => p.id === line.staffId);
  const canHelp = !!main && canHaveHelper(s.category, s.commissions, main.position);
  const possibleExtra = extraFor(s.levelExtras, main, true);
  return (
    <div className="space-y-2">
      <SimpleSelect
        value={line.staffId}
        onValueChange={(staffId) => {
          const next = roster.find((p) => p.id === staffId);
          const keepHelper = !!next && canHaveHelper(s.category, s.commissions, next.position);
          onChange({ staffId, ...(keepHelper ? {} : { helperId: null }) });
        }}
        placeholder="Chọn thợ làm"
        invalid={!line.staffId}
        className="h-9"
        options={roster.filter((p) => canPerform(s.commissions, p.position)).map(personOption)}
      />
      {canHelp && (
        <SimpleSelect
          value={line.helperId ?? NONE}
          onValueChange={(v) => onChange({ helperId: v === NONE ? null : v })}
          className="h-9"
          options={[{ value: NONE, label: "Không có thợ phụ" }, ...roster.filter((p) => p.position === "ASSISTANT_BARBER").map(personOption)]}
        />
      )}
      {main && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={line.asked} onChange={(e) => onChange({ asked: e.target.checked })} className="size-4 accent-primary" />
          Khách yêu cầu thợ này
          {possibleExtra > 0 && <span className={cn("text-muted-foreground tabular-nums", extra > 0 && "font-medium text-foreground")}>+{vnd.format(possibleExtra)}</span>}
        </label>
      )}
      {s.isPriceFrom && (
        <FormField label="Giá thực tế" hint={`Thấp nhất ${vnd.format(minPrice)}`}>
          <NumberInput value={line.price} onChange={(price) => onChange({ price })} placeholder={minPrice.toLocaleString("vi-VN")} suffix="đ" aria-label={`Giá thực tế ${s.name}`} />
        </FormField>
      )}
    </div>
  );
}
