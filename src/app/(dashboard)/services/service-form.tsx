"use client";

import { useState, useTransition } from "react";
import { Scissors } from "lucide-react";
import { BranchPriceFields, fromDraft, toDraft, type BranchOption } from "@/components/dashboard/branch-price-fields";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Switch } from "@/components/ui/switch";
import { EXTRA_LEVELS, levelExtra, SERVICE_CATEGORY } from "@/lib/catalog";
import { vnd } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { Position, ServiceCategory } from "@/generated/prisma/enums";
import { POSITION_STYLE } from "../staff/staff-badges";
import { saveService } from "./actions";
import type { ServiceRow } from "./types";

const EARNERS: Position[] = ["MAIN_BARBER", "ASSISTANT_BARBER", "SHAMPOO"]; // lễ tân không hưởng hoa hồng dịch vụ
const CATEGORY_OPTIONS = (Object.keys(SERVICE_CATEGORY) as ServiceCategory[]).map((c) => ({ value: c, label: SERVICE_CATEGORY[c].label }));

type Props = { service: ServiceRow | null; branches: BranchOption[]; onCancel: () => void; onDone: (message: string) => void };

export function ServiceForm({ service, branches, onCancel, onDone }: Props) {
  const [name, setName] = useState(service?.name ?? "");
  const [category, setCategory] = useState<ServiceCategory>(service?.category ?? "CUT");
  const [price, setPrice] = useState(service?.price ?? null);
  const [isPriceFrom, setIsPriceFrom] = useState(service?.isPriceFrom ?? false);
  const [duration, setDuration] = useState<number | null>(service?.durationMinutes ?? 30);
  const [rates, setRates] = useState<Partial<Record<Position, number | null>>>(() =>
    Object.fromEntries((service?.commissions ?? []).map((c) => [c.position, c.ratePercent])),
  );
  const [extras, setExtras] = useState<Record<number, number | null>>(() => Object.fromEntries((service?.levelExtras ?? []).map((e) => [e.level, e.amount])));
  const [branchPrices, setBranchPrices] = useState(() => toDraft(service?.branchPrices ?? []));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const levelExtras = EXTRA_LEVELS.flatMap((level) => (extras[level] ? [{ level, amount: extras[level] }] : []));

  function submit() {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await saveService(service?.id ?? null, {
        name,
        category,
        price: price as number, // để trống thì server báo "Nhập giá"
        isPriceFrom,
        durationMinutes: duration as number,
        commissions: (Object.entries(rates) as [Position, number | null][]).flatMap(([position, ratePercent]) =>
          ratePercent ? [{ position, ratePercent }] : [],
        ),
        branchPrices: fromDraft(branchPrices),
        levelExtras,
      });
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  }

  return (
    <SheetForm
      icon={Scissors}
      title={service ? "Sửa dịch vụ" : "Thêm dịch vụ"}
      subtitle={name.trim() || "Điền thông tin bên dưới"}
      error={serverError}
      pending={pending}
      submitLabel={service ? "Lưu thay đổi" : "Thêm dịch vụ"}
      onCancel={onCancel}
      onSubmit={submit}
    >
      <FormField label="Tên dịch vụ" htmlFor="name" error={errors.name} required>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Cắt tóc" aria-invalid={!!errors.name} className="h-9" autoFocus />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nhóm" htmlFor="category" error={errors.category}>
          <SimpleSelect id="category" value={category} onValueChange={(v) => setCategory(v as ServiceCategory)} options={CATEGORY_OPTIONS} className="h-9" />
        </FormField>
        <FormField label="Thời gian làm" htmlFor="duration" error={errors.durationMinutes}>
          <NumberInput id="duration" value={duration} onChange={setDuration} max={600} aria-invalid={!!errors.durationMinutes} className="pr-14" suffix="phút" />
        </FormField>
      </div>
      <FormField label="Giá chung" htmlFor="price" error={errors.price} required>
        <NumberInput id="price" value={price} onChange={setPrice} placeholder="60.000" suffix="đ" aria-invalid={!!errors.price} />
      </FormField>
      <label className="flex items-center justify-between gap-4 rounded-lg border p-3 text-sm">
        <span>
          <span className="font-medium">Giá tùy khách</span>
          <span className="block text-xs text-muted-foreground">
            Hiện là “từ {price ? vnd.format(price) : "…"}”. Thu ngân nhập giá thật khi tính tiền.
          </span>
        </span>
        <Switch checked={isPriceFrom} onCheckedChange={setIsPriceFrom} />
      </label>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Cộng thêm khi khách chọn thợ giỏi</legend>
        <div className="divide-y rounded-lg border">
          {EXTRA_LEVELS.map((level) => {
            const inherited = levelExtra(levelExtras, level - 1);
            return (
              <label key={level} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="flex-1">Thợ chính bậc {level}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {price && levelExtras.length > 0 ? `= ${vnd.format(price + levelExtra(levelExtras, level))}` : ""}
                </span>
                <div className="w-32">
                  <NumberInput
                    value={extras[level] ?? null}
                    onChange={(v) => setExtras({ ...extras, [level]: v })}
                    max={10_000_000}
                    placeholder={inherited.toLocaleString("vi-VN")}
                    suffix="đ"
                    className="h-8 text-right"
                  />
                </div>
              </label>
            );
          })}
        </div>
        <p className={errors.levelExtras ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {errors.levelExtras ?? "Bậc 1 là giá chung. Để trống thì bằng bậc dưới. Khách không chọn thợ thì vẫn tính giá chung."}
        </p>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Hoa hồng cho người làm</legend>
        <div className="divide-y rounded-lg border">
          {EARNERS.map((p) => {
            const rate = rates[p] ?? null;
            return (
              <label key={p} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className={cn("size-2 shrink-0 rounded-full", POSITION_STYLE[p].dot)} />
                <span className="flex-1">{POSITION_LABEL[p]}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{rate && price ? `≈ ${vnd.format(Math.round((price * rate) / 100))}` : ""}</span>
                <div className="w-20">
                  <NumberInput value={rate} onChange={(v) => setRates({ ...rates, [p]: v })} max={100} placeholder="0" suffix="%" className="h-8 text-right" />
                </div>
              </label>
            );
          })}
        </div>
        <p className={errors.commissions ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {errors.commissions ?? "Ai làm thì người đó hưởng theo chức danh của mình. Hai người cùng làm thì mỗi người một phần."}
        </p>
      </fieldset>

      <BranchPriceFields branches={branches} commonPrice={price} value={branchPrices} onChange={setBranchPrices} error={errors.branchPrices} />
    </SheetForm>
  );
}
