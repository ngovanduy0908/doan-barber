"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { MonthDays, MonthTiles } from "@/components/attendance/month-days";
import { MonthSwitch } from "@/components/dashboard/month-switch";
import { Card } from "@/components/ui/card";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import { usePagination } from "@/hooks/use-pagination";
import type { MonthPerson } from "@/lib/attendance-month";
import { POSITION_LABEL } from "@/lib/labels";
import { monthLabel } from "@/lib/payroll";
import { shortBranch } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { AttendanceTabs } from "../tabs";

const ALL = "all";
const GRID = "md:grid-cols-[minmax(0,1fr)_repeat(6,5.5rem)_1rem]";
const COLUMNS = [
  { key: "worked", label: "Ngày công" },
  { key: "off", label: "Nghỉ" },
  { key: "late", label: "Đi muộn", minutes: "lateMinutes", bad: true },
  { key: "early", label: "Về sớm", minutes: "earlyMinutes", bad: true },
  { key: "noOut", label: "Quên ra ca", bad: true },
  { key: "missing", label: "Không chấm", bad: true },
] as const;

export function MonthView({ people, branches, month, isCurrent, grace }: { people: MonthPerson[]; branches: { id: string; name: string }[]; month: string; isCurrent: boolean; grace: number }) {
  const [branch, setBranch] = useState(ALL);
  const [open, setOpen] = useState<MonthPerson | null>(null);
  const shown = people.filter((p) => branch === ALL || p.branchId === branch);
  const { pageItems, paging } = usePagination(shown, { storageKey: "attendance-month", filterKey: branch, sizes: [10, 20, 50] });

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Chấm công</h1>
          <p className="text-muted-foreground">Trễ hoặc về sớm quá {grace} phút mới tính. Về sớm chỉ để xem, chưa trừ thưởng.</p>
        </div>
        <AttendanceTabs active="month" />
      </div>

      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
          <MonthSwitch month={month} isCurrent={isCurrent} path="/attendance/month" />
          {branches.length > 1 && <SimpleSelect value={branch} onValueChange={setBranch} className="h-9 sm:w-60" options={[{ value: ALL, label: "Tất cả chi nhánh" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />}
        </div>
        <div className={cn("hidden gap-x-3 border-b bg-muted/30 px-4 py-2 text-sm text-muted-foreground md:grid", GRID)}>
          <span>Nhân viên</span>
          {COLUMNS.map((c) => (
            <span key={c.key} className="text-right">
              {c.label}
            </span>
          ))}
        </div>
        {pageItems.length === 0 && <p className="px-4 py-12 text-center font-medium">{monthLabel(month)} chưa có ai</p>}
        <ul className="divide-y">
          {pageItems.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setOpen(p)} className={cn("grid w-full grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-3 px-4 py-3 text-left tabular-nums hover:bg-muted/50", GRID)}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{[p.position && POSITION_LABEL[p.position], branches.length > 1 && p.branch && shortBranch(p.branch)].filter(Boolean).join(" · ")}</span>
                  <span className="block text-sm md:hidden">
                    {COLUMNS.filter((c) => c.key === "worked" || p[c.key] > 0)
                      .map((c) => `${c.label} ${p[c.key]}`)
                      .join(", ")}
                  </span>
                </span>
                {COLUMNS.map((c) => (
                  <span key={c.key} className="hidden text-right md:block">
                    <span className={cn("block font-medium", !p[c.key] ? "text-muted-foreground" : "bad" in c && "text-red-700")}>{p[c.key]}</span>
                    {"minutes" in c && p[c.minutes] > 0 && <span className="block text-xs text-muted-foreground">{p[c.minutes]} phút</span>}
                  </span>
                ))}
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
        {shown.length > 0 && <PaginationBar {...paging} unit="người" />}
      </Card>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          {open && (
            <>
              <SheetHeader className="border-b p-5">
                <SheetTitle className="text-lg">{open.name}</SheetTitle>
                <SheetDescription>Chuyên cần {monthLabel(month).toLowerCase()}</SheetDescription>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto">
                <MonthTiles person={open} />
                <MonthDays days={open.days} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
