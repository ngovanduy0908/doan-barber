"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, Calculator, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { formatDateTime, vnd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { checkCash, closeCash, type CountResult } from "../actions";

type CloseRow = {
  id: string;
  closedAt: string;
  closedBy: string;
  cashIn: number;
  tipPaid: number;
  expense: number;
  expectedCash: number;
  countedCash: number;
  leftInDrawer: number;
  note: string | null;
  /** Chênh lệch của những lần đếm trước đó */
  earlier: number[];
};
type FormProps = {
  branchId: string;
  openingCash: number | null; // null = chưa chốt lần nào, phải tự nhập
  billCount: number;
  wrong: { id: string; code: string; href: string }[];
  tips: { userId: string; name: string; amount: number }[];
};

export function CloseView({ header, closes, ...form }: FormProps & { header: React.ReactNode; closes: CloseRow[] }) {
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      {header}
      <div className="grid items-start gap-4 lg:grid-cols-[26rem_minmax(0,1fr)]">
        <CloseForm {...form} />
        <Card className="gap-0 p-0">
          <h2 className="border-b p-4 font-semibold">Các lần chốt gần đây</h2>
          {closes.length === 0 ? (
            <p className="p-6 text-center text-muted-foreground">Chưa chốt ca lần nào</p>
          ) : (
            <ul className="divide-y">
              {closes.map((c) => {
                const diff = c.countedCash - c.expectedCash;
                return (
                  <li key={c.id} className="space-y-1 p-4 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium tabular-nums">{formatDateTime(c.closedAt)}</p>
                      <Diff value={diff} />
                    </div>
                    <p className="text-muted-foreground tabular-nums">
                      {c.closedBy} đếm {vnd.format(c.countedCash)}, phải có {vnd.format(c.expectedCash)}, để lại quầy {vnd.format(c.leftInDrawer)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {[`Thu tiền mặt ${vnd.format(c.cashIn)}`, c.tipPaid && `trả tip ${vnd.format(c.tipPaid)}`, c.expense && `chi khác ${vnd.format(c.expense)}`].filter(Boolean).join(", ")}
                    </p>
                    {c.earlier.length > 0 && <p className="text-xs text-amber-800 tabular-nums">Đếm lại, trước đó {c.earlier.map(gapText).join(", ")}</p>}
                    {c.note && <p className="text-xs">Ghi chú: {c.note}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

const gapText = (d: number) => `${d > 0 ? "thừa" : "thiếu"} ${vnd.format(Math.abs(d))}`;

function Diff({ value }: { value: number }) {
  return (
    <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium tabular-nums", value === 0 ? "bg-emerald-100 text-emerald-900" : "bg-red-100 text-red-900")}>
      {value === 0 ? "Khớp" : `${value > 0 ? "Thừa" : "Thiếu"} ${vnd.format(Math.abs(value))}`}
    </span>
  );
}

function CloseForm({ branchId, openingCash, billCount, wrong, tips }: FormProps) {
  const [opening, setOpening] = useState<number | null>(openingCash);
  const [paid, setPaid] = useState(() => new Set(tips.map((t) => t.userId)));
  const [expense, setExpense] = useState<number | null>(null);
  const [counted, setCounted] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [result, setResult] = useState<Extract<CountResult, { ok: true }> | null>(null); // có rồi thì khóa các ô, muốn sửa phải Đếm lại
  const nothing = billCount === 0 && tips.length === 0 && !expense;
  const locked = !!result;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const count = {
        branchId,
        openingCash: opening as number, // ô trống = null, server báo lỗi
        expense: expense ?? 0,
        countedCash: counted as number,
        leftInDrawer: left as number,
        tipUserIds: [...paid],
      };
      const r = result ? await closeCash({ ...count, note, expectedCash: result.expectedCash }) : await checkCash(count);
      if (!r.ok) {
        setServerError(r.error);
        setErrors(r.fieldErrors ?? {});
      } else if ("expectedCash" in r) setResult(r);
      // Chốt xong trang tự tải lại: các ô về trống, lần chốt hiện bên cạnh
    });
  }

  return (
    <Card className="p-0">
      <form onSubmit={submit} noValidate className="space-y-4 p-4">
        <div>
          <h2 className="font-semibold">Đếm tiền chốt ca</h2>
          <p className="text-sm text-muted-foreground tabular-nums">{billCount} phiếu từ lần chốt trước. Đếm tiền trong quầy và nhập trước, web sẽ cho biết khớp hay lệch.</p>
        </div>
        {wrong.length > 0 && (
          <div role="alert" className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p>Còn phiếu báo sai chờ quản lý xử lý. Xử lý xong mới chốt ca được:</p>
            {wrong.map((b) => (
              <Link key={b.id} href={b.href} className="mr-3 inline-block font-medium underline underline-offset-4">
                {b.code}
              </Link>
            ))}
          </div>
        )}

        <FormField label="Tiền để sẵn ở quầy đầu ca" htmlFor="opening" error={errors.openingCash} hint={openingCash === null ? "Lần đầu nhập tay. Từ lần sau web lấy số để lại của lần chốt trước." : "Số để lại từ lần chốt trước."}>
          <NumberInput id="opening" value={opening} onChange={setOpening} disabled={locked || openingCash !== null} suffix="đ" aria-invalid={!!errors.openingCash} />
        </FormField>

        {tips.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-sm font-medium">Trả tip chuyển khoản cho thợ</legend>
            <div className="divide-y rounded-lg border">
              {tips.map((t) => (
                <label key={t.userId} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                  <input
                    type="checkbox"
                    disabled={locked}
                    checked={paid.has(t.userId)}
                    onChange={(e) => {
                      const next = new Set(paid);
                      if (e.target.checked) next.add(t.userId);
                      else next.delete(t.userId);
                      setPaid(next);
                    }}
                    className="size-4 accent-primary"
                  />
                  <span className="flex-1">{t.name}</span>
                  <span className="font-medium tabular-nums">{vnd.format(t.amount)}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Lấy tiền mặt ở quầy đưa thợ. Ai chưa trả thì bỏ chọn, lần chốt sau web nhắc lại.</p>
          </fieldset>
        )}

        <FormField label="Chi khác từ quầy" htmlFor="expense" error={errors.expense} hint="Mua đồ dùng, nước uống… Ghi rõ vào ghi chú.">
          <NumberInput id="expense" value={expense} onChange={setExpense} disabled={locked} placeholder="0" suffix="đ" aria-invalid={!!errors.expense} />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Đếm được" htmlFor="counted" error={errors.countedCash}>
            <NumberInput id="counted" value={counted} onChange={setCounted} disabled={locked} suffix="đ" aria-invalid={!!errors.countedCash} />
          </FormField>
          <FormField label="Để lại cho ca sau" htmlFor="left" error={errors.leftInDrawer}>
            <NumberInput id="left" value={left} onChange={setLeft} disabled={locked} suffix="đ" aria-invalid={!!errors.leftInDrawer} />
          </FormField>
        </div>
        {result && counted !== null && left !== null && (
          <>
            <dl role="status" className="space-y-1 rounded-lg bg-muted p-3 text-sm tabular-nums">
              <Line label="Đầu ca" value={vnd.format(result.openingCash)} />
              <Line label="Thu tiền mặt" value={`+${vnd.format(result.cashIn)}`} />
              {result.tipPaid > 0 && <Line label="Trả tip" value={`-${vnd.format(result.tipPaid)}`} />}
              {result.expense > 0 && <Line label="Chi khác" value={`-${vnd.format(result.expense)}`} />}
              <div className="flex justify-between border-t pt-1 text-base font-semibold">
                <dt>Quầy phải có</dt>
                <dd>{vnd.format(result.expectedCash)}</dd>
              </div>
              <div className="flex items-center justify-between text-base font-semibold">
                <dt>Bạn đếm được</dt>
                <dd>{vnd.format(counted)}</dd>
              </div>
              <div className="flex items-center justify-between pt-1">
                <dt className="text-muted-foreground">Mang về {vnd.format(counted - left)}</dt>
                <dd>
                  <Diff value={counted - result.expectedCash} />
                </dd>
              </div>
            </dl>
            <p className="text-sm text-muted-foreground tabular-nums">Chuyển khoản {vnd.format(result.transferIn)}, đối chiếu với sao kê ngân hàng.</p>
          </>
        )}
        <FormField label="Ghi chú" htmlFor="note" error={errors.note}>
          <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bắt buộc khi tiền lệch hoặc có chi khác" className="h-9" />
        </FormField>

        {serverError && (
          <p role="alert" className="flex gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {serverError}
          </p>
        )}
        <div className="flex gap-2">
          {result && (
            <Button
              type="button"
              variant="outline"
              className="h-11"
              disabled={pending}
              onClick={() => {
                setResult(null);
                setCounted(null);
                setServerError(null);
              }}
            >
              Đếm lại
            </Button>
          )}
          <Button type="submit" className="h-11 flex-1" disabled={pending || nothing || wrong.length > 0}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : result ? <CheckCircle2 className="size-4" /> : <Calculator className="size-4" />}
            {pending ? "Đang xử lý…" : nothing ? "Chưa có phiếu để chốt" : result ? "Chốt ca" : "Kiểm tra"}
          </Button>
        </div>
        {!nothing && !result && <p className="text-xs text-muted-foreground">Mỗi lần bấm Kiểm tra đều được lưu lại, nên đếm kỹ trước khi bấm.</p>}
      </form>
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
