"use client";

import { useState, useTransition } from "react";
import { SlidersHorizontal } from "lucide-react";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { savePayRules } from "./actions";

export type PayRules = { from: string; percent: number; branches: { id: string; name: string; attendanceBonus: number }[] };

export function RulesSheet({ rules, onCancel, onDone }: { rules: PayRules; onCancel: () => void; onDone: (message: string) => void }) {
  const [from, setFrom] = useState(rules.from);
  const [percent, setPercent] = useState<number | null>(rules.percent);
  const [bonuses, setBonuses] = useState<Record<string, number | null>>(() => Object.fromEntries(rules.branches.map((b) => [b.id, b.attendanceBonus || null])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await savePayRules({ afterHoursFrom: from, afterHoursPercent: percent ?? 0, bonuses: rules.branches.map((b) => ({ branchId: b.id, amount: bonuses[b.id] ?? 0 })) });
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  };

  return (
    <SheetForm icon={SlidersHorizontal} title="Mức thưởng" subtitle="Áp dụng cho tháng chưa chốt lương" error={serverError} pending={pending} submitLabel="Lưu" onCancel={onCancel} onSubmit={submit}>
      <section className="space-y-3">
        <div>
          <h3 className="font-medium">Thưởng chuyên cần mỗi tháng</h3>
          <p className="text-sm text-muted-foreground">Được khi làm đủ cả tháng, không nghỉ không lương, không đi muộn. Nghỉ tháng trong số ngày cho phép và phép năm vẫn được. Để trống là không thưởng.</p>
        </div>
        {rules.branches.map((b) => (
          <FormField key={b.id} label={b.name} htmlFor={`bonus-${b.id}`}>
            <NumberInput id={`bonus-${b.id}`} value={bonuses[b.id]} onChange={(v) => setBonuses({ ...bonuses, [b.id]: v })} max={100_000_000} placeholder="0" suffix="đ" />
          </FormField>
        ))}
      </section>
      <section className="space-y-3 border-t pt-5">
        <div>
          <h3 className="font-medium">Khách làm ngoài giờ</h3>
          <p className="text-sm text-muted-foreground">Khách bắt đầu làm từ giờ này thì thợ hưởng mức riêng trên tiền dịch vụ. Có thợ phụ thì thợ phụ giữ mức thường, phần còn lại về thợ chính.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Từ mấy giờ" htmlFor="from" error={errors.afterHoursFrom}>
            <Input id="from" type="time" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9" aria-invalid={!!errors.afterHoursFrom} />
          </FormField>
          <FormField label="Thợ hưởng" htmlFor="percent" error={errors.afterHoursPercent} hint="0 là không áp dụng.">
            <NumberInput id="percent" value={percent} onChange={setPercent} max={100} placeholder="0" suffix="%" aria-invalid={!!errors.afterHoursPercent} />
          </FormField>
        </div>
        <p className="text-sm text-muted-foreground">Mức này được ghi vào phiếu lúc thanh toán, nên đổi ở đây chỉ áp dụng cho phiếu lập sau đó.</p>
      </section>
    </SheetForm>
  );
}
