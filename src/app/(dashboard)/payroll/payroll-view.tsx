"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Lock, LockOpen, Search, SlidersHorizontal } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import { usePagination } from "@/hooks/use-pagination";
import { monthOf } from "@/lib/dates";
import { formatDateTime, vnd } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/labels";
import { monthLabel, shiftMonth, type Slip } from "@/lib/payroll";
import { shortBranch } from "@/lib/schedule";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { lockPayroll, unlockPayroll } from "./actions";
import { PaySheet } from "./pay-sheet";
import { RulesSheet, type PayRules } from "./rules-sheet";

type Props = { month: string; today: string; locked: { at: string; by: string } | null; slips: Slip[]; rules: PayRules };

const total = (slips: Slip[], pick: (s: Slip) => number) => slips.reduce((n, s) => n + pick(s), 0);
const GRID = "md:grid-cols-[minmax(0,1fr)_8rem_8rem_7rem_8rem_8.5rem]";

export function PayrollView({ month, today, locked, slips, rules }: Props) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [branch, setBranch] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingRules, setEditingRules] = useState(false);
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();

  const branches = [...new Set(slips.map((s) => s.branch).filter((b): b is string => !!b))];
  const inBranch = slips.filter((s) => branch === "all" || s.branch === branch);
  const shown = inBranch.filter((s) => plainText(s.name).includes(plainText(q.trim())));
  const { pageItems, paging } = usePagination(shown, { storageKey: "payroll", filterKey: `${q}|${branch}`, sizes: [10, 20, 50] });
  const open = slips.find((s) => s.userId === openId) ?? null;
  const missing = slips.filter((s) => s.baseSalary === null).length;
  const isCurrent = month === monthOf(today);
  const net = total(slips, (s) => s.net);
  const go = (m: string) => router.push(`/payroll?month=${m}`);

  const tiles = [
    { label: "Tổng thực nhận", value: total(inBranch, (s) => s.net) },
    { label: "Lương cứng", value: total(inBranch, (s) => s.base - s.unpaidCut) },
    { label: "Hoa hồng", value: total(inBranch, (s) => s.commission) },
    { label: "Thưởng chuyên cần", value: total(inBranch, (s) => s.attendance) },
  ];

  const confirmLock = () =>
    startTransition(async () => {
      const r = await (locked ? unlockPayroll(month) : lockPayroll(month, net));
      setAsking(false);
      setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
    });

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6 fit:min-h-[calc(100svh-3.5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Bảng lương</h1>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="flex flex-1 items-center gap-1">
            <Button variant="outline" size="icon" className="size-9" aria-label="Tháng trước" onClick={() => go(shiftMonth(month, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <p className="min-w-32 flex-1 text-center font-medium tabular-nums">{monthLabel(month)}</p>
            <Button variant="outline" size="icon" className="size-9" aria-label="Tháng sau" disabled={isCurrent} onClick={() => go(shiftMonth(month, 1))}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <Button variant="outline" className="h-9" onClick={() => setEditingRules(true)}>
            <SlidersHorizontal className="size-4" /> Mức thưởng
          </Button>
          {!isCurrent && slips.length > 0 && (
            <Button variant={locked ? "outline" : "default"} className="h-9" onClick={() => setAsking(true)}>
              {locked ? <LockOpen className="size-4" /> : <Lock className="size-4" />} {locked ? "Mở chốt" : "Chốt lương"}
            </Button>
          )}
        </div>
      </div>

      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      <p className="text-sm text-muted-foreground">
        {locked
          ? `Đã chốt lúc ${formatDateTime(locked.at)}, ${locked.by}. Số liệu được giữ nguyên.`
          : isCurrent
            ? "Tạm tính: lương cứng và chuyên cần tính cho cả tháng, hoa hồng tính tới lúc này. Hết tháng mới chốt được."
            : "Chưa chốt. Xem lại từng người rồi bấm Chốt lương."}
        {!locked && missing > 0 && <b className="font-medium text-amber-800"> Còn {missing} người chưa nhập lương cứng.</b>}
      </p>

      <dl className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border bg-card px-4 py-3 shadow-xs">
            <dt className="text-sm text-muted-foreground">{t.label}</dt>
            <dd className="text-lg font-semibold sm:text-2xl">{vnd.format(t.value)}</dd>
          </div>
        ))}
      </dl>

      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm nhân viên…" aria-label="Tìm nhân viên" className="h-9 pl-9" />
          </div>
          {branches.length > 1 && (
            <SimpleSelect value={branch} onValueChange={setBranch} className="h-9 sm:w-64" options={[{ value: "all", label: "Tất cả chi nhánh" }, ...branches.map((b) => ({ value: b, label: b }))]} />
          )}
        </div>
        {pageItems.length === 0 ? (
          <p className="py-16 text-center font-medium">{slips.length ? "Không tìm thấy ai" : "Tháng này chưa có ai để tính lương"}</p>
        ) : (
          <>
            <div className={cn("hidden gap-x-4 border-b bg-muted/30 px-4 py-2 text-sm text-muted-foreground md:grid", GRID)}>
              <span>Nhân viên</span>
              {["Lương cứng", "Hoa hồng", "Chuyên cần", "Cộng, trừ khác", "Thực nhận"].map((h) => (
                <span key={h} className="text-right">
                  {h}
                </span>
              ))}
            </div>
            <ul className="divide-y">
              {pageItems.map((s) => {
                const other = s.bonus - s.penalty - s.advance;
                return (
                  <li key={s.userId}>
                    <button type="button" onClick={() => { setNotice(null); setOpenId(s.userId); }} className={cn("grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 text-left tabular-nums hover:bg-muted/50", GRID)}>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{s.name}</span>
                        <span className="block truncate text-sm text-muted-foreground">{[s.position && POSITION_LABEL[s.position], s.branch && shortBranch(s.branch), !s.isActive && "đã khóa"].filter(Boolean).join(" · ")}</span>
                        {s.baseSalary === null && <span className="block text-sm text-amber-800 md:hidden">Chưa nhập lương cứng</span>}
                      </span>
                      <span className="hidden text-right text-sm md:block">{s.baseSalary === null ? <span className="text-amber-800">Chưa nhập</span> : vnd.format(s.base - s.unpaidCut)}</span>
                      <span className="hidden text-right text-sm md:block">{vnd.format(s.commission)}</span>
                      <span className="hidden text-right text-sm md:block">{s.attendanceLost ? <span className="text-red-700">Mất thưởng</span> : vnd.format(s.attendance)}</span>
                      <span className="hidden text-right text-sm md:block">{vnd.format(other)}</span>
                      <span className={cn("text-right font-semibold", s.net < 0 && "text-red-700")}>{vnd.format(s.net)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <PaginationBar {...paging} unit="người" />
          </>
        )}
      </Card>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-lg">{open && <PaySheet key={open.userId} slip={open} locked={!!locked} today={today} />}</SheetContent>
      </Sheet>
      <Sheet open={editingRules} onOpenChange={setEditingRules}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-lg">
          {editingRules && (
            <RulesSheet
              rules={rules}
              onCancel={() => setEditingRules(false)}
              onDone={(text) => {
                setEditingRules(false);
                setNotice({ tone: "success", text });
              }}
            />
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        copy={
          !asking
            ? null
            : locked
              ? { title: `Mở chốt lương ${monthLabel(month).toLowerCase()}?`, desc: "Phiếu lương đã chốt sẽ bị bỏ và tính lại theo mức lương, thưởng hiện tại. Nếu đã trả lương thì nên ghi cộng trừ vào tháng sau thay vì mở chốt.", cta: "Mở chốt", destructive: true }
              : { title: `Chốt lương ${monthLabel(month).toLowerCase()}?`, desc: `${slips.length} người, tổng thực nhận ${vnd.format(net)}. Chốt xong thì không sửa được các khoản và không hủy được phiếu của tháng này.`, cta: "Chốt lương" }
        }
        pending={pending}
        onClose={() => setAsking(false)}
        onConfirm={confirmLock}
      />
    </div>
  );
}
