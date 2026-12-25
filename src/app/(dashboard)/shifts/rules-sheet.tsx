"use client";

import { useState, useTransition } from "react";
import { ClipboardList } from "lucide-react";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Switch } from "@/components/ui/switch";
import type { WorkRules } from "@/lib/schedule";
import { saveWorkRules } from "./actions";

type NumberKey = "monthlyOffDays" | "annualLeaveDays" | "maxOffInRow" | "noticeDays" | "maxOffPerBranch" | "lateGrace";
const NUMBERS: { key: NumberKey; label: string; hint: string; suffix: string; limit: boolean }[] = [
  { key: "monthlyOffDays", label: "Nghỉ mỗi tháng", hint: "Luật lao động: bình quân ít nhất 4 ngày/tháng. Không cộng dồn sang tháng sau.", suffix: "ngày", limit: true },
  { key: "annualLeaveDays", label: "Phép năm", hint: "Luật lao động: ít nhất 12 ngày/năm với người đã làm đủ 12 tháng.", suffix: "ngày", limit: true },
  { key: "maxOffInRow", label: "Nghỉ liền tối đa", hint: "Để thợ không dồn hết ngày nghỉ vào một đợt.", suffix: "ngày", limit: false },
  { key: "noticeDays", label: "Báo trước ít nhất", hint: "Để kịp tìm người làm thay.", suffix: "ngày", limit: false },
  { key: "maxOffPerBranch", label: "Cùng nghỉ một ngày tối đa", hint: "Tính riêng cho từng chi nhánh.", suffix: "người", limit: false },
];

export function RulesSheet({ rules, onCancel, onDone }: { rules: WorkRules; onCancel: () => void; onDone: (message: string) => void }) {
  const [form, setForm] = useState<Omit<WorkRules, NumberKey> & Record<NumberKey, number | null>>(rules);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  function submit() {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await saveWorkRules(form as WorkRules); // ô trống = null, server sẽ báo lỗi
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  }

  const numberField = ({ key, label, hint, suffix }: (typeof NUMBERS)[number]) => (
    <FormField key={key} label={label} htmlFor={key} error={errors[key]} hint={hint}>
      <NumberInput id={key} value={form[key]} onChange={(v) => set({ [key]: v })} max={999} suffix={suffix} className="pr-14" aria-invalid={!!errors[key]} />
    </FormField>
  );

  return (
    <SheetForm icon={ClipboardList} title="Quy định làm việc" subtitle="Áp dụng cho cả chuỗi" error={serverError} pending={pending} submitLabel="Lưu quy định" onCancel={onCancel} onSubmit={submit}>
      <section className="space-y-3">
        <h3 className="font-medium">Giờ làm cả ngày</h3>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Giờ vào" htmlFor="workStart" error={errors.workStart}>
            <Input id="workStart" type="time" value={form.workStart} onChange={(e) => set({ workStart: e.target.value })} className="h-9" aria-invalid={!!errors.workStart} />
          </FormField>
          <FormField label="Giờ về" htmlFor="workEnd" error={errors.workEnd}>
            <Input id="workEnd" type="time" value={form.workEnd} onChange={(e) => set({ workEnd: e.target.value })} className="h-9" aria-invalid={!!errors.workEnd} />
          </FormField>
        </div>
        {numberField({ key: "lateGrace", label: "Cho phép trễ", hint: "Vào ca trễ quá số phút này thì web ghi đi muộn, mất thưởng chuyên cần tháng đó.", suffix: "phút", limit: false })}
      </section>
      <section className="space-y-3 border-t pt-4">
        <div>
          <h3 className="font-medium">Số ngày được nghỉ</h3>
          <p className="text-xs text-muted-foreground">Hết số ngày này thì phải chọn “Nghỉ thêm không lương”.</p>
        </div>
        {NUMBERS.filter((n) => n.limit).map(numberField)}
      </section>
      <section className="space-y-3 border-t pt-4">
        <div>
          <h3 className="font-medium">Nhắc khi xếp lịch</h3>
          <p className="text-xs text-muted-foreground">Vượt mức thì web nhắc, người xếp vẫn lưu được nếu thấy cần.</p>
        </div>
        {NUMBERS.filter((n) => !n.limit).map(numberField)}
        <label className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <span>
            <span className="text-sm font-medium">Tránh nghỉ thứ 7, chủ nhật</span>
            <span className="block text-xs text-muted-foreground">Hai ngày đông khách nhất tuần.</span>
          </span>
          <Switch checked={form.avoidWeekend} onCheckedChange={(v) => set({ avoidWeekend: v })} />
        </label>
      </section>
    </SheetForm>
  );
}
