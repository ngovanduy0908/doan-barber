"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type FilterStat = { key: string; label: string; value: number; icon: LucideIcon; tone: string };

// Hàng thẻ thống kê, bấm vào thì lọc danh sách bên dưới
export function FilterStats({ stats, selected, onSelect }: { stats: FilterStat[]; selected: string | null; onSelect: (key: string) => void }) {
  return (
    <div className="grid shrink-0 grid-cols-2 gap-3 md:grid-cols-4 md:gap-4 fit:max-lg:gap-2">
      {stats.map((s) => (
        <button
          key={s.key}
          type="button"
          aria-pressed={selected === s.key}
          onClick={() => onSelect(s.key)}
          className={cn(
            "rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-primary/50 fit:max-lg:p-3",
            selected === s.key && "border-primary ring-2 ring-primary/20",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground fit:max-lg:text-xs">{s.label}</span>
            <s.icon className={cn("size-4 shrink-0", s.tone)} />
          </div>
          <div className="mt-2 text-3xl font-semibold tabular-nums">{s.value}</div>
        </button>
      ))}
    </div>
  );
}
