"use client";

import { useState, useTransition } from "react";
import { CalendarRange } from "lucide-react";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { DayOffType } from "@/generated/prisma/enums";
import { longDay } from "@/lib/dates";
import { DAY_OFF, type DayPlan, type WorkRules } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { saveDays, setLate } from "./actions";
import type { BranchInfo, StaffWeek } from "./types";

type Props = {
  staff: StaffWeek;
  date: string;
  plan: DayPlan;
  branches: BranchInfo[];
  rules: WorkRules;
  month: string;
  /** Đã ghi đi muộn chưa; null = ngày này không ghi được (chưa tới, hoặc nghỉ) */
  late: boolean | null;
  isAdmin: boolean;
  onCancel: () => void;
  onDone: (message: string) => void;
};

// Xếp một hoặc nhiều ngày cho một người: đi làm (giờ, chi nhánh) hoặc nghỉ
export function DaySheet({ staff, date, plan, branches, rules, month, late, isAdmin, onCancel, onDone }: Props) {
  const work = plan.kind === "WORK" ? plan : null;
  const [mode, setMode] = useState<"WORK" | "OFF">(plan.kind === "OFF" ? "OFF" : "WORK");
  const [from, setFrom] = useState(date);
  const [to, setTo] = useState(date);
  const [branchId, setBranchId] = useState(work?.branchId ?? staff.homeBranchId);
  const [start, setStart] = useState(work?.start ?? rules.workStart);
  const [end, setEnd] = useState(work?.end ?? rules.workEnd);
  const [type, setType] = useState<DayOffType>(plan.kind === "OFF" ? plan.type : "MONTHLY");
  const [note, setNote] = useState(plan.kind === "NONE" ? "" : (plan.note ?? ""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  // Đổi bất cứ ô nào thì phải xem lại cảnh báo từ đầu
  const edit =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setWarnings([]);
      setServerError(null);
    };
  const changeFrom = (v: string) => {
    edit(setFrom)(v);
    if (to < v || to === from) setTo(v);
  };

  function submit() {
    const confirmed = warnings.length > 0;
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const base = { userId: staff.id, from, to, note, confirmed };
      const r = await saveDays(mode === "WORK" ? { ...base, mode, branchId, start, end } : { ...base, mode, type });
      if (r.ok) return onDone(r.message);
      if ("warnings" in r) return setWarnings(r.warnings);
      setWarnings([]);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  }

  const usage: Partial<Record<DayOffType, string>> = {
    MONTHLY: `Tháng ${Number(month.slice(5))} đã dùng ${staff.monthlyUsed}/${rules.monthlyOffDays} ngày`,
    ANNUAL: `Năm ${month.slice(0, 4)} đã dùng ${staff.annualUsed}/${rules.annualLeaveDays} ngày`,
  };
  const branchOptions = branches.filter((b) => b.isActive || b.id === staff.homeBranchId);

  return (
    <SheetForm
      icon={CalendarRange}
      title={staff.name}
      subtitle={longDay(date)}
      error={serverError}
      warnings={warnings}
      pending={pending}
      submitLabel={warnings.length ? "Vẫn lưu" : "Lưu lịch"}
      onCancel={onCancel}
      onSubmit={submit}
    >
      {late !== null && (
        <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <p className="text-sm">
            <span className="block font-medium">{late ? "Đã ghi đi muộn" : "Đi làm đúng giờ"}</span>
            <span className="text-muted-foreground">Đi muộn thì mất thưởng chuyên cần của tháng.</span>
          </p>
          <Button
            type="button"
            variant="outline"
            className="h-9 shrink-0"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const r = await setLate(staff.id, date, !late);
                if (r.ok) onDone(r.message);
                else setServerError(r.error);
              })
            }
          >
            {late ? "Bỏ đi muộn" : "Ghi đi muộn"}
          </Button>
        </div>
      )}

      <Tabs value={mode} onValueChange={(v) => edit(setMode)(v as "WORK" | "OFF")}>
        <TabsList className="w-full">
          <TabsTrigger value="WORK">Đi làm</TabsTrigger>
          <TabsTrigger value="OFF">Nghỉ</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-2 gap-3">
        <FormField label="Từ ngày" htmlFor="from" error={errors.from}>
          <Input id="from" type="date" value={from} min={staff.since} onChange={(e) => changeFrom(e.target.value)} className="h-9" aria-invalid={!!errors.from} />
        </FormField>
        <FormField label="Đến ngày" htmlFor="to" error={errors.to}>
          <Input id="to" type="date" value={to} min={from} onChange={(e) => edit(setTo)(e.target.value)} className="h-9" aria-invalid={!!errors.to} />
        </FormField>
      </div>

      {mode === "WORK" ? (
        <>
          <FormField
            label="Làm tại chi nhánh"
            htmlFor="branch"
            error={errors.branchId}
            hint={
              !isAdmin
                ? "Chuyển sang chi nhánh khác thì nhờ Admin."
                : branchId === staff.homeBranchId
                  ? "Chọn chi nhánh khác để điều động trong các ngày này."
                  : "Điều động tạm. Chi nhánh gốc của nhân viên không đổi."
            }
          >
            <SimpleSelect
              id="branch"
              value={branchId}
              onValueChange={edit(setBranchId)}
              disabled={!isAdmin}
              invalid={!!errors.branchId}
              className="h-9"
              options={branchOptions.map((b) => ({ value: b.id, label: b.id === staff.homeBranchId ? `${b.name} (chi nhánh gốc)` : b.name }))}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Giờ vào" htmlFor="start" error={errors.start}>
              <Input id="start" type="time" value={start} onChange={(e) => edit(setStart)(e.target.value)} className="h-9" aria-invalid={!!errors.start} />
            </FormField>
            <FormField label="Giờ về" htmlFor="end" error={errors.end}>
              <Input id="end" type="time" value={end} onChange={(e) => edit(setEnd)(e.target.value)} className="h-9" aria-invalid={!!errors.end} />
            </FormField>
          </div>
        </>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium">Loại nghỉ</legend>
          {(Object.keys(DAY_OFF) as DayOffType[]).map((t) => (
            <label
              key={t}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors hover:border-primary/50 has-focus-visible:ring-2 has-focus-visible:ring-ring",
                type === t && "border-primary bg-primary/5",
              )}
            >
              <input type="radio" name="offType" value={t} checked={type === t} onChange={() => edit(setType)(t)} className="mt-1 accent-primary" />
              <span>
                <span className="font-medium">{DAY_OFF[t].label}</span>
                <span className="block text-xs text-muted-foreground">{DAY_OFF[t].hint}</span>
                {usage[t] && <span className="block text-xs font-medium tabular-nums">{usage[t]}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <FormField label="Ghi chú" htmlFor="note" error={errors.note}>
        <Input id="note" value={note} onChange={(e) => edit(setNote)(e.target.value)} placeholder={mode === "OFF" ? "Lý do nghỉ…" : "Lý do đổi giờ, điều động…"} className="h-9" />
      </FormField>
    </SheetForm>
  );
}
