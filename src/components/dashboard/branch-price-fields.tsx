"use client";

import { NumberInput } from "@/components/ui/number-input";
import type { BranchPrice } from "@/lib/catalog";

export type BranchOption = { id: string; name: string };
export type BranchPriceDraft = Record<string, number | null>;

export const toDraft = (prices: BranchPrice[]): BranchPriceDraft => Object.fromEntries(prices.map((p) => [p.branchId, p.price]));
export const fromDraft = (draft: BranchPriceDraft): BranchPrice[] =>
  Object.entries(draft).flatMap(([branchId, price]) => (price === null ? [] : [{ branchId, price }]));

type Props = { branches: BranchOption[]; commonPrice: number | null; value: BranchPriceDraft; onChange: (v: BranchPriceDraft) => void; error?: string };

// Giá riêng từng chi nhánh, để trống = theo giá chung
export function BranchPriceFields({ branches, commonPrice, value, onChange, error }: Props) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Giá riêng theo chi nhánh</legend>
      <div className="divide-y rounded-lg border">
        {branches.map((b) => (
          <label key={b.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">{b.name}</span>
            <div className="w-36 shrink-0">
              <NumberInput
                value={value[b.id] ?? null}
                onChange={(v) => onChange({ ...value, [b.id]: v })}
                placeholder={commonPrice ? commonPrice.toLocaleString("vi-VN") : "Giá chung"}
                suffix="đ"
                className="h-8 text-right"
              />
            </div>
          </label>
        ))}
      </div>
      <p className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        {error ?? "Để trống thì dùng giá chung. Chỉ điền ở chi nhánh khác giá."}
      </p>
    </fieldset>
  );
}
