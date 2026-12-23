"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import type { presets, Range } from "@/lib/report-range";
import { cn } from "@/lib/utils";

type Props = { range: Range; today: string; options: ReturnType<typeof presets>; branches: { id: string; name: string }[]; branchId: string | null };

export function ReportFilters({ range, today, options, branches, branchId }: Props) {
  const router = useRouter();
  const [custom, setCustom] = useState(range);
  const [pending, startTransition] = useTransition();
  const go = (r: Range, branch = branchId) => {
    const query = new URLSearchParams({ from: r.from, to: r.to });
    if (branch) query.set("branch", branch);
    startTransition(() => router.push(`/reports?${query}`, { scroll: false }));
  };
  const selected = options.find((o) => o.from === range.from && o.to === range.to)?.key;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={selected === o.key}
          onClick={() => go(o)}
          className={cn("h-9 rounded-full border bg-card px-3.5 text-sm", selected === o.key ? "border-primary bg-primary/15 font-medium" : "hover:border-primary/50")}
        >
          {o.label}
        </button>
      ))}
      <form
        className="flex w-full items-center gap-2 sm:w-auto"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom.from && custom.to) go(custom);
        }}
      >
        <Input type="date" aria-label="Từ ngày" value={custom.from} max={today} onChange={(e) => setCustom({ ...custom, from: e.target.value })} className="h-9 min-w-0 flex-1 bg-card px-2 text-sm sm:w-36" />
        <span className="text-muted-foreground">–</span>
        <Input type="date" aria-label="Đến ngày" value={custom.to} max={today} onChange={(e) => setCustom({ ...custom, to: e.target.value })} className="h-9 min-w-0 flex-1 bg-card px-2 text-sm sm:w-36" />
        <Button type="submit" variant="outline" className="h-9" disabled={!custom.from || !custom.to || (custom.from === range.from && custom.to === range.to)}>
          Xem
        </Button>
      </form>
      {branches.length > 1 && (
        <SimpleSelect
          value={branchId ?? "all"}
          onValueChange={(v) => go(range, v === "all" ? null : v)}
          className="h-9 w-full bg-card sm:w-64"
          options={[{ value: "all", label: "Tất cả chi nhánh" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
        />
      )}
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Đang tải" />}
    </div>
  );
}
