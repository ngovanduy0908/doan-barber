"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SimpleSelect } from "@/components/ui/simple-select";
import { usePagination } from "@/hooks/use-pagination";
import type { OvertimeStatus } from "@/generated/prisma/enums";
import { OVERTIME_BADGE, OVERTIME_LABEL } from "@/lib/billing";
import { vnd } from "@/lib/format";
import { cn } from "@/lib/utils";

export type CommissionRow = {
  id: string;
  code: string;
  when: string;
  /** Đang hưởng mức ngoài giờ */
  afterHours: boolean;
  overtime: OvertimeStatus | null;
  note: string | null;
  amount: number;
  /** Số tiền nếu được duyệt mức ngoài giờ */
  ifApproved: number;
  lines: { id: string; name: string; product: boolean; paid: number; rate: number; amount: number }[];
};

const FILTERS = [
  { value: "all", label: "Tất cả phiếu" },
  { value: "late", label: "Phiếu ngoài giờ" },
  { value: "pending", label: "Đang chờ duyệt" },
];

export function CommissionList({ rows }: { rows: CommissionRow[] }) {
  const [filter, setFilter] = useState("all");
  const shown = rows.filter((r) => filter === "all" || (filter === "pending" ? r.overtime === "PENDING" : r.afterHours || r.overtime));
  const { pageItems, paging } = usePagination(shown, { storageKey: "commission", filterKey: filter, sizes: [10, 20, 50] });
  const waiting = rows.filter((r) => r.overtime === "PENDING");
  const total = (list: CommissionRow[]) => list.reduce((n, r) => n + r.amount, 0);
  const tiles = [
    { label: "Số phiếu", value: String(rows.length) },
    { label: "Hoa hồng", value: vnd.format(total(rows)) },
    ...(waiting.length ? [{ label: `Thêm nếu duyệt ${waiting.length} phiếu`, value: vnd.format(waiting.reduce((n, r) => n + r.ifApproved - r.amount, 0)) }] : []),
  ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border bg-card px-4 py-3 shadow-xs">
            <dt className="text-sm text-muted-foreground">{t.label}</dt>
            <dd className="text-xl font-semibold tabular-nums sm:text-2xl">{t.value}</dd>
          </div>
        ))}
      </dl>
      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0">
        <div className="border-b p-3">
          <SimpleSelect value={filter} onValueChange={setFilter} className="h-9 w-full sm:w-56" options={FILTERS} />
        </div>
        {pageItems.length === 0 ? (
          <p className="px-4 py-12 text-center font-medium">{rows.length ? "Không có phiếu nào thuộc loại này" : "Tháng này bạn chưa có phiếu nào"}</p>
        ) : (
          <ul className="divide-y">
            {pageItems.map((r) => (
              <li key={r.id} className="space-y-1 px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 text-sm text-muted-foreground tabular-nums">
                    {r.when} · #{r.code.slice(7)}
                  </p>
                  <p className="shrink-0 font-semibold tabular-nums">{vnd.format(r.amount)}</p>
                </div>
                {r.lines.map((l) => (
                  <div key={l.id} className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">{l.name}</span>
                    <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                      {vnd.format(l.paid)} × {l.rate}% = {vnd.format(l.amount)}
                    </span>
                  </div>
                ))}
                {r.overtime ? (
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", OVERTIME_BADGE[r.overtime])}>Ngoài giờ: {OVERTIME_LABEL[r.overtime].toLowerCase()}</span>
                    {r.overtime === "PENDING" && <span className="text-muted-foreground tabular-nums">được duyệt thì {vnd.format(r.ifApproved)}</span>}
                    {r.overtime === "REJECTED" && r.note && <span className="text-muted-foreground">{r.note}</span>}
                  </p>
                ) : (
                  r.afterHours && <p className="text-sm text-muted-foreground">Mức ngoài giờ</p>
                )}
              </li>
            ))}
          </ul>
        )}
        {shown.length > 0 && <PaginationBar {...paging} unit="phiếu" />}
      </Card>
    </>
  );
}
