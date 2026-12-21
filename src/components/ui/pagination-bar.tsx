"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SimpleSelect } from "@/components/ui/simple-select";
import type { Paging } from "@/hooks/use-pagination";
import { cn } from "@/lib/utils";

// Thanh phân trang đặt cuối danh sách: "1–10 / 23 người", số dòng mỗi trang, các nút trang.
// Khung danh sách gắn data-paged-list để điện thoại tự cuộn về đầu danh sách khi sang trang.
export function PaginationBar({ page, pageCount, size, sizes, total, from, to, unit, onPageChange, onSizeChange }: Paging & { unit: string }) {
  const go = (p: number) => (e: React.MouseEvent) => {
    const list = e.currentTarget.closest("[data-paged-list]");
    onPageChange(p);
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: "start" });
  };

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-3 py-2.5 text-sm text-muted-foreground sm:px-4">
      <div className="flex items-center gap-3">
        <SimpleSelect
          value={String(size)}
          onValueChange={(v) => onSizeChange(Number(v))}
          options={sizes.map((s) => ({ value: String(s), label: `${s} / trang` }))}
          className="h-8 w-28 text-foreground"
        />
        <span className="tabular-nums">
          <b className="text-foreground">
            {from}–{to}
          </b>{" "}
          / {total} {unit}
        </span>
      </div>

      <nav aria-label="Phân trang" className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="size-8" aria-label="Trang trước" disabled={page <= 1} onClick={go(page - 1)}>
          <ChevronLeft className="size-4" />
        </Button>
        {pageList(page, pageCount).map((p, i) =>
          p === null ? (
            <span key={`gap-${i}`} className="w-5 text-center">
              …
            </span>
          ) : (
            <Button
              key={p}
              variant={p === page ? "default" : "ghost"}
              className={cn("h-8 min-w-8 px-2 tabular-nums", p !== page && "text-foreground")}
              aria-label={`Trang ${p}`}
              aria-current={p === page ? "page" : undefined}
              onClick={go(p)}
            >
              {p}
            </Button>
          ),
        )}
        <Button variant="ghost" size="icon" className="size-8" aria-label="Trang sau" disabled={page >= pageCount} onClick={go(page + 1)}>
          <ChevronRight className="size-4" />
        </Button>
      </nav>
    </div>
  );
}

// 1 … 4 [5] 6 … 12 (null = dấu ba chấm)
function pageList(page: number, count: number): (number | null)[] {
  if (count <= 6) return Array.from({ length: count }, (_, i) => i + 1);
  const start = Math.max(2, Math.min(page - 1, count - 3));
  const end = Math.min(count - 1, Math.max(page + 1, 4));
  const middle = Array.from({ length: end - start + 1 }, (_, i) => start + i);
  return [1, ...(start > 2 ? [null] : []), ...middle, ...(end < count - 1 ? [null] : []), count];
}
