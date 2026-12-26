"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ReviewRow } from "@/components/overview/review-item";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { SimpleSelect } from "@/components/ui/simple-select";
import { usePagination } from "@/hooks/use-pagination";
import { vnd } from "@/lib/format";
import { monthLabel, shiftMonth } from "@/lib/payroll";
import { BIG_DISCOUNT, type ReviewItem } from "@/lib/review-types";

const ALL = "all";
const KINDS = [
  { value: ALL, label: "Tất cả việc" },
  { value: "CANCEL", label: "Phiếu bị hủy" },
  { value: "DISCOUNT", label: "Giảm giá nhiều" },
  { value: "GAP", label: "Chốt ca lệch tiền" },
  { value: "RECOUNT", label: "Đếm lại mới khớp" },
  { value: "EXPENSE", label: "Chi tiền từ quầy" },
];

type Props = {
  items: ReviewItem[];
  discounts: { whoId: string; who: string; branchId: string; amount: number }[];
  month: string;
  isCurrent: boolean;
  branches: { id: string; name: string }[];
};
type Person = { id: string; name: string; cancels: number; cancelled: number; discounts: number; discounted: number; short: number; over: number; expense: number };

export function ReviewView({ items, discounts, month, isCurrent, branches }: Props) {
  const [branch, setBranch] = useState(ALL);
  const [kind, setKind] = useState(ALL);
  const here = (x: { branchId: string }) => branch === ALL || x.branchId === branch;
  const shown = items.filter((i) => here(i) && (kind === ALL || i.kind === kind));
  const { pageItems, paging } = usePagination(shown, { storageKey: "review", filterKey: `${month}|${branch}|${kind}`, sizes: [10, 20, 50] });

  const people = new Map<string, Person>();
  const of = (id: string, name: string) => {
    const p = people.get(id) ?? { id, name, cancels: 0, cancelled: 0, discounts: 0, discounted: 0, short: 0, over: 0, expense: 0 };
    people.set(id, p);
    return p;
  };
  for (const i of items.filter(here)) {
    if (i.kind === "CANCEL") {
      const p = of(i.whoId, i.who);
      p.cancels++;
      p.cancelled += i.amount;
    } else if (i.kind === "GAP") {
      // Thừa và thiếu để riêng, không bù cho nhau
      const p = of(i.whoId, i.who);
      if (i.amount < 0) p.short -= i.amount;
      else p.over += i.amount;
    } else if (i.kind === "EXPENSE") of(i.whoId, i.who).expense += i.amount;
  }
  for (const d of discounts.filter(here)) {
    const p = of(d.whoId, d.who);
    p.discounts++;
    p.discounted += d.amount;
  }
  const weight = (p: Person) => p.cancelled + p.discounted + p.short + p.expense;
  const rows = [...people.values()].sort((a, b) => weight(b) - weight(a));

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Cần xem lại</h1>
          <p className="text-muted-foreground">
            Phiếu bị hủy, giảm giá từ {BIG_DISCOUNT.percent}% hoặc {vnd.format(BIG_DISCOUNT.amount)}, ca chốt lệch tiền hoặc đếm lại mới khớp, và tiền chi từ quầy. Chỉ Admin thấy trang này.
          </p>
        </div>
        <div className="flex w-full items-center gap-1 sm:w-auto">
          <Button variant="outline" size="icon" className="size-9" aria-label="Tháng trước" nativeButton={false} render={<Link href={`/review?month=${shiftMonth(month, -1)}`} />}>
            <ChevronLeft className="size-4" />
          </Button>
          <p className="min-w-32 flex-1 text-center font-medium tabular-nums">{monthLabel(month)}</p>
          {isCurrent ? (
            <Button variant="outline" size="icon" className="size-9" aria-label="Tháng sau" disabled>
              <ChevronRight className="size-4" />
            </Button>
          ) : (
            <Button variant="outline" size="icon" className="size-9" aria-label="Tháng sau" nativeButton={false} render={<Link href={`/review?month=${shiftMonth(month, 1)}`} />}>
              <ChevronRight className="size-4" />
            </Button>
          )}
        </div>
      </div>

      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
          <SimpleSelect value={kind} onValueChange={setKind} className="h-9 sm:w-48" options={KINDS} />
          <SimpleSelect value={branch} onValueChange={setBranch} className="h-9 sm:w-60" options={[{ value: ALL, label: "Tất cả chi nhánh" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
        </div>
        {pageItems.length === 0 ? (
          <p className="px-4 py-12 text-center font-medium">Không có việc nào cần xem lại</p>
        ) : (
          <>
            <ul className="divide-y">
              {pageItems.map((i) => (
                <li key={i.id}>
                  <ReviewRow item={i} showNew />
                </li>
              ))}
            </ul>
            <PaginationBar {...paging} unit="việc" />
          </>
        )}
      </Card>

      {rows.length > 0 && (
        <Card className="gap-0 overflow-hidden p-0">
          <div className="border-b px-4 py-3">
            <h2 className="font-semibold">Cộng theo từng người</h2>
            <p className="text-sm text-muted-foreground">Tính cả những lần giảm giá ít, để thấy ai giảm lắt nhắt nhiều lần.</p>
          </div>
          <ul className="divide-y">
            {rows.map((p) => (
              <li key={p.id} className="grid gap-x-4 px-4 py-3 tabular-nums lg:grid-cols-[minmax(0,1fr)_repeat(4,minmax(0,1fr))]">
                <span className="truncate font-medium">{p.name}</span>
                <span className="text-sm">Hủy {p.cancels} phiếu{p.cancels > 0 && `, ${vnd.format(p.cancelled)}`}</span>
                <span className="text-sm">Giảm giá {p.discounts} lần{p.discounts > 0 && `, ${vnd.format(p.discounted)}`}</span>
                <span className="text-sm">{[p.short && `Quầy thiếu ${vnd.format(p.short)}`, p.over && `thừa ${vnd.format(p.over)}`].filter(Boolean).join(", ") || "Quầy không lệch"}</span>
                <span className="text-sm">{p.expense ? `Chi từ quầy ${vnd.format(p.expense)}` : "Không chi từ quầy"}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
