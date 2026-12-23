"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import type { PayEntryType } from "@/generated/prisma/enums";
import { dayMonth, monthBounds, monthOf } from "@/lib/dates";
import { vnd } from "@/lib/format";
import { ENTRY_LABEL, monthLabel, slipLines, type Slip } from "@/lib/payroll";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/validation";
import { addEntry, removeEntry, savePay } from "./actions";

type Message = { ok: boolean; text: string } | null;

// Chi tiết lương một người. Lưu khoản nào thì số ở trên đổi ngay
export function PaySheet({ slip: s, locked, today }: { slip: Slip; locked: boolean; today: string }) {
  const late = s.entries.filter((e) => e.type === "LATE");
  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="border-b p-5">
        <SheetTitle className="pr-8 text-lg">{s.name}</SheetTitle>
        <SheetDescription>
          {monthLabel(s.month)}
          {locked && ", đã chốt"}
        </SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        <section>
          <dl className="space-y-2.5">
            {slipLines(s).map((l) => (
              <div key={l.key} className="flex justify-between gap-4">
                <dt className="min-w-0">
                  {l.label}
                  {l.detail && <span className="block text-sm break-words text-muted-foreground">{l.detail}</span>}
                </dt>
                <dd className={cn("shrink-0 tabular-nums", l.amount < 0 && "text-red-700")}>{vnd.format(l.amount)}</dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between border-t pt-3">
              <dt className="font-semibold">Thực nhận</dt>
              <dd className={cn("text-2xl font-semibold", s.net < 0 && "text-red-700")}>{vnd.format(s.net)}</dd>
            </div>
          </dl>
          {s.net < 0 && <p className="mt-2 text-sm text-red-700">Đang âm: đã ứng hoặc trừ nhiều hơn lương. Phần thiếu nhớ ghi trừ vào tháng sau.</p>}
          <p className="mt-2 text-sm text-muted-foreground">Tip không nằm trong lương vì đã trả tiền mặt lúc chốt ca.</p>
          <Button variant="outline" className="mt-3 h-9" nativeButton={false} render={<Link href={`/payslip/${s.month}/${s.userId}`} target="_blank" prefetch={false} />}>
            <Printer className="size-4" /> In phiếu lương
          </Button>
        </section>
        {!locked && (
          <>
            <Entries slip={s} today={today} />
            <SalaryForm slip={s} />
          </>
        )}
        {locked && late.length > 0 && <p className="text-sm text-muted-foreground">Đi muộn: {late.map((e) => dayMonth(e.date)).join(", ")}</p>}
      </div>
    </div>
  );
}

function useAction() {
  const [message, setMessage] = useState<Message>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<ActionResult>, onOk?: () => void) =>
    startTransition(async () => {
      const r = await action();
      setMessage({ ok: r.ok, text: r.ok ? r.message : r.error });
      setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
      if (r.ok) onOk?.();
    });
  return { message, errors, pending, run };
}

function Result({ message }: { message: Message }) {
  if (!message) return null;
  return (
    <p role={message.ok ? "status" : "alert"} className={cn("flex gap-2 text-sm", message.ok ? "text-emerald-700" : "text-red-700")}>
      {!message.ok && <AlertCircle className="mt-0.5 size-4 shrink-0" />} {message.text}
    </p>
  );
}

function Entries({ slip: s, today }: { slip: Slip; today: string }) {
  const { from, to } = monthBounds(s.month);
  const lastDay = monthOf(today) === s.month ? today : to;
  const [type, setType] = useState<PayEntryType>("BONUS");
  const [date, setDate] = useState(lastDay);
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const { message, errors, pending, run } = useAction();

  return (
    <section className="space-y-3 border-t pt-5">
      <h3 className="font-semibold">Thưởng, ứng, phạt, đi muộn</h3>
      {s.entries.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {s.entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-1.5 pr-1.5 pl-3 text-sm">
              <span className="w-11 shrink-0 text-muted-foreground tabular-nums">{dayMonth(e.date)}</span>
              <span className="min-w-0 flex-1 break-words">
                {ENTRY_LABEL[e.type]}
                {e.note && <span className="text-muted-foreground"> · {e.note}</span>}
              </span>
              {e.type !== "LATE" && <span className="tabular-nums">{vnd.format(e.type === "BONUS" ? e.amount : -e.amount)}</span>}
              <Button variant="ghost" size="icon" aria-label={`Xóa ${ENTRY_LABEL[e.type].toLowerCase()} ngày ${dayMonth(e.date)}`} disabled={pending} onClick={() => run(() => removeEntry(e.id))}>
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="space-y-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => addEntry(s.userId, { type, date, amount: type === "LATE" ? 0 : (amount ?? 0), note }),
            () => {
              setAmount(null);
              setNote("");
            },
          );
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Khoản" htmlFor="type">
            <SimpleSelect id="type" value={type} onValueChange={(v) => setType(v as PayEntryType)} className="h-9" options={(Object.keys(ENTRY_LABEL) as PayEntryType[]).map((t) => ({ value: t, label: ENTRY_LABEL[t] }))} />
          </FormField>
          <FormField label="Ngày" htmlFor="date" error={errors.date}>
            <Input id="date" type="date" value={date} min={from} max={lastDay} onChange={(e) => setDate(e.target.value)} className="h-9" aria-invalid={!!errors.date} />
          </FormField>
          {type !== "LATE" && (
            <FormField label="Số tiền" htmlFor="amount" error={errors.amount}>
              <NumberInput id="amount" value={amount} onChange={setAmount} max={500_000_000} suffix="đ" aria-invalid={!!errors.amount} />
            </FormField>
          )}
          <FormField label={type === "LATE" || type === "ADVANCE" ? "Ghi chú" : "Lý do"} htmlFor="entryNote" error={errors.note}>
            <Input id="entryNote" value={note} onChange={(e) => setNote(e.target.value)} className="h-9" aria-invalid={!!errors.note} />
          </FormField>
        </div>
        {type === "LATE" && <p className="text-sm text-muted-foreground">Đi muộn làm mất thưởng chuyên cần của tháng, không tự trừ tiền. Muốn trừ thêm thì ghi một khoản Phạt.</p>}
        <Result message={message} />
        <Button type="submit" variant="outline" className="h-9" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />} Thêm khoản này
        </Button>
      </form>
    </section>
  );
}

function SalaryForm({ slip: s }: { slip: Slip }) {
  const [base, setBase] = useState(s.baseSalary);
  const [start, setStart] = useState(s.startDate ?? "");
  const [end, setEnd] = useState(s.endDate ?? "");
  const { message, errors, pending, run } = useAction();
  return (
    <form
      className="space-y-3 border-t pt-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        run(() => savePay(s.userId, { baseSalary: base, startDate: start, endDate: end }));
      }}
    >
      <h3 className="font-semibold">Mức lương cứng</h3>
      <FormField label="Lương cứng một tháng" htmlFor="base" error={errors.baseSalary} hint="Người chỉ hưởng hoa hồng thì nhập 0.">
        <NumberInput id="base" value={base} onChange={setBase} max={500_000_000} suffix="đ" aria-invalid={!!errors.baseSalary} />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Ngày vào làm" htmlFor="start" error={errors.startDate}>
          <Input id="start" type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-9" aria-invalid={!!errors.startDate} />
        </FormField>
        <FormField label="Ngày làm cuối" htmlFor="end" error={errors.endDate}>
          <Input id="end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="h-9" aria-invalid={!!errors.endDate} />
        </FormField>
      </div>
      <p className="text-sm text-muted-foreground">Vào làm hoặc nghỉ việc giữa tháng thì lương cứng tự chia theo số ngày. Bỏ trống là làm đủ tháng. Đổi mức lương áp dụng cho mọi tháng chưa chốt.</p>
      {!s.isActive && !s.endDate && <p className="text-sm text-amber-800">Tài khoản này đã khóa. Điền ngày làm cuối để không tính lương cứng cả tháng.</p>}
      <Result message={message} />
      <Button type="submit" className="h-9" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" />} Lưu lương cứng
      </Button>
    </form>
  );
}
