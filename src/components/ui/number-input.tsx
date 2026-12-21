"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "max"> & {
  value: number | null;
  onChange: (v: number | null) => void;
  suffix?: string;
  max?: number;
};

// Ô nhập số nguyên, tự chấm hàng nghìn: 250000 -> 250.000. Để trống = null
export function NumberInput({ value, onChange, suffix, className, max = 999_999_999, ...props }: Props) {
  return (
    <div className="relative">
      <Input
        inputMode="numeric"
        autoComplete="off"
        value={value === null ? "" : value.toLocaleString("vi-VN")}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "");
          onChange(digits ? Math.min(Number(digits), max) : null);
        }}
        className={cn("h-9 tabular-nums", suffix && "pr-8", className)}
        {...props}
      />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">{suffix}</span>}
    </div>
  );
}
