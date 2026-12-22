"use client";

import { useMemo, useState, useTransition } from "react";
import { Clock, FlaskConical, MoreHorizontal, Pencil, Plus, Power, PowerOff, Scissors, Search, Sparkles, Tags, Trash2 } from "lucide-react";
import type { BranchOption } from "@/components/dashboard/branch-price-fields";
import { ConfirmDialog, type ConfirmCopy } from "@/components/dashboard/confirm-dialog";
import { FilterStats } from "@/components/dashboard/filter-stats";
import { NoticeBanner, type Notice } from "@/components/dashboard/notice-banner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePagination } from "@/hooks/use-pagination";
import { priceAt, SERVICE_CATEGORY } from "@/lib/catalog";
import { vnd } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/labels";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import type { ServiceCategory } from "@/generated/prisma/enums";
import { POSITION_STYLE } from "../staff/staff-badges";
import { deleteService, setServiceActive } from "./actions";
import { ServiceForm } from "./service-form";
import type { ServiceRow } from "./types";

const ALL = "all";
const PAGE_SIZES = [5, 10, 20, 50];
type Confirm = { kind: "stop" | "delete"; service: ServiceRow } | null;

export function ServicesView({ services, branches, canEdit }: { services: ServiceRow[]; branches: BranchOption[]; canEdit: boolean }) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  // Xem giá ở chi nhánh nào. Quản lý luôn xem chi nhánh mình
  const [branch, setBranch] = useState(canEdit ? ALL : (branches[0]?.id ?? ALL));
  const [form, setForm] = useState<{ service: ServiceRow | null } | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const term = plainText(q);
    return services.filter(
      (s) =>
        (!term || plainText(s.name).includes(term)) &&
        (category === ALL || s.category === category) &&
        (status === ALL || s.isActive === (status === "active")),
    );
  }, [services, q, category, status]);
  const { pageItems, paging } = usePagination(filtered, { storageKey: "services", filterKey: [q, category, status].join("|"), sizes: PAGE_SIZES });

  const count = (c: ServiceCategory) => services.filter((s) => s.category === c && s.isActive).length;
  const hasFilter = !!q || category !== ALL || status !== ALL;
  const clearFilters = () => {
    setQ("");
    setCategory(ALL);
    setStatus(ALL);
  };

  function run(action: () => ReturnType<typeof deleteService>) {
    startTransition(async () => {
      const r = await action();
      setConfirm(null);
      setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
    });
  }

  const actions = (s: ServiceRow) =>
    canEdit && (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-8" aria-label={`Thao tác với ${s.name}`} />}>
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => setForm({ service: s })}>
            <Pencil /> Sửa
          </DropdownMenuItem>
          {s.isActive ? (
            <DropdownMenuItem onClick={() => setConfirm({ kind: "stop", service: s })}>
              <PowerOff /> Tạm ngưng
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => run(() => setServiceActive(s.id, true))}>
              <Power /> Mở lại
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setConfirm({ kind: "delete", service: s })}>
            <Trash2 /> Xóa
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6 fit:h-[calc(100svh-3.5rem)]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dịch vụ & giá</h1>
          <p className="text-muted-foreground">
            {canEdit ? "Bảng giá chung cả chuỗi và hoa hồng cho thợ." : `Bảng giá áp dụng tại ${branches[0]?.name ?? "chi nhánh của bạn"}.`}
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => setForm({ service: null })} className="h-10 gap-2 px-4 shadow-sm shadow-primary/30">
            <Plus className="size-4" /> Thêm dịch vụ
          </Button>
        )}
      </div>

      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      <FilterStats
        selected={q || status !== ALL ? null : category}
        onSelect={(key) => {
          clearFilters();
          setCategory(key);
        }}
        stats={[
          { key: ALL, label: "Đang phục vụ", value: services.filter((s) => s.isActive).length, icon: Tags, tone: "text-foreground" },
          { key: "CUT", label: SERVICE_CATEGORY.CUT.label, value: count("CUT"), icon: Scissors, tone: "text-blue-600" },
          { key: "CHEMICAL", label: SERVICE_CATEGORY.CHEMICAL.label, value: count("CHEMICAL"), icon: FlaskConical, tone: "text-rose-600" },
          { key: "CARE", label: SERVICE_CATEGORY.CARE.label, value: count("CARE"), icon: Sparkles, tone: "text-amber-600" },
        ]}
      />

      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0 fit:min-h-104 fit:flex-1">
        <div className="flex shrink-0 flex-col gap-3 border-b p-3 sm:p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm dịch vụ…" aria-label="Tìm dịch vụ" className="h-9 pl-9" />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
            {canEdit && (
              <SimpleSelect
                value={branch}
                onValueChange={setBranch}
                className="col-span-2 h-9 sm:col-span-1 lg:w-56"
                options={[{ value: ALL, label: "Giá chung" }, ...branches.map((b) => ({ value: b.id, label: `Giá tại ${b.name}` }))]}
              />
            )}
            <SimpleSelect
              value={category}
              onValueChange={setCategory}
              className="h-9 lg:w-44"
              options={[
                { value: ALL, label: "Mọi nhóm" },
                ...(Object.keys(SERVICE_CATEGORY) as ServiceCategory[]).map((c) => ({ value: c, label: SERVICE_CATEGORY[c].label })),
              ]}
            />
            <SimpleSelect
              value={status}
              onValueChange={setStatus}
              className="h-9 lg:w-40"
              options={[
                { value: ALL, label: "Mọi trạng thái" },
                { value: "active", label: "Đang phục vụ" },
                { value: "stopped", label: "Tạm ngưng" },
              ]}
            />
          </div>
        </div>

        {pageItems.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <p className="font-medium">{hasFilter ? "Không có dịch vụ nào khớp bộ lọc" : "Chưa có dịch vụ nào"}</p>
            {hasFilter && (
              <Button variant="outline" onClick={clearFilters}>
                Xóa bộ lọc
              </Button>
            )}
          </div>
        ) : (
          <>
            <div key={`${paging.page}-${paging.size}`} className="hidden min-h-0 flex-1 flex-col md:flex">
              <Table containerClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
                <TableHeader className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)]">
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="pl-4">Dịch vụ</TableHead>
                    <TableHead>Nhóm</TableHead>
                    <TableHead className="text-right">Giá</TableHead>
                    <TableHead className="pl-6">Hoa hồng</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="w-12 pr-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((s) => (
                    <TableRow key={s.id} className={cn(!s.isActive && "opacity-60")}>
                      <TableCell className="pl-4">
                        <ServiceName service={s} />
                      </TableCell>
                      <TableCell>
                        <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", SERVICE_CATEGORY[s.category].badge)}>
                          {SERVICE_CATEGORY[s.category].label}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <PriceText service={s} branch={branch} />
                      </TableCell>
                      <TableCell className="pl-6">
                        <Commissions service={s} />
                      </TableCell>
                      <TableCell>
                        <StatusText active={s.isActive} />
                      </TableCell>
                      <TableCell className="pr-4 text-right">{actions(s)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y md:hidden">
              {pageItems.map((s) => (
                <li key={s.id} className={cn("space-y-2 p-3", !s.isActive && "opacity-60")}>
                  <div className="flex items-start justify-between gap-2">
                    <ServiceName service={s} />
                    {actions(s)}
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <Commissions service={s} />
                    <PriceText service={s} branch={branch} />
                  </div>
                  {!s.isActive && <StatusText active={false} />}
                </li>
              ))}
            </ul>
            <PaginationBar {...paging} unit="dịch vụ" />
          </>
        )}
      </Card>

      <Sheet open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-lg">
          {form && (
            <ServiceForm
              key={form.service?.id ?? "new"}
              service={form.service}
              branches={branches}
              onCancel={() => setForm(null)}
              onDone={(text) => {
                setForm(null);
                setNotice({ tone: "success", text });
              }}
            />
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        copy={confirm && confirmCopy(confirm)}
        pending={pending}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && run(() => (confirm.kind === "delete" ? deleteService(confirm.service.id) : setServiceActive(confirm.service.id, false)))}
      />
    </div>
  );
}

function confirmCopy({ kind, service }: NonNullable<Confirm>): ConfirmCopy {
  return kind === "delete"
    ? {
        title: `Xóa hẳn ${service.name}?`,
        desc: "Mất cả giá riêng và hoa hồng của dịch vụ này, không lấy lại được. Nếu chỉ nghỉ một thời gian thì nên chọn “Tạm ngưng”.",
        cta: "Xóa dịch vụ",
        destructive: true,
      }
    : { title: `Tạm ngưng ${service.name}?`, desc: "Dịch vụ sẽ không hiện khi tính tiền và đặt lịch. Có thể mở lại bất cứ lúc nào.", cta: "Tạm ngưng" };
}

function ServiceName({ service: s }: { service: ServiceRow }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn("h-9 w-1 shrink-0 rounded-full", SERVICE_CATEGORY[s.category].bar)} />
      <div>
        <p className="font-medium">{s.name}</p>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Clock className="size-3" /> {s.durationMinutes} phút
        </p>
      </div>
    </div>
  );
}

function PriceText({ service: s, branch }: { service: ServiceRow; branch: string }) {
  const price = priceAt(s, branch);
  const common = branch === ALL && s.branchPrices.length ? `${s.branchPrices.length} chi nhánh giá riêng` : null;
  const note = common ?? (price !== s.price ? `Giá chung ${vnd.format(s.price)}` : null);
  return (
    <div className="text-right">
      <p className="font-semibold tabular-nums">
        {s.isPriceFrom && <span className="text-xs font-normal text-muted-foreground">từ </span>}
        {vnd.format(price)}
      </p>
      {note && <p className="text-xs text-primary">{note}</p>}
      {s.levelExtras.map((e) => (
        <p key={e.level} className="text-xs text-muted-foreground tabular-nums">
          Thợ bậc {e.level}: {vnd.format(price + e.amount)}
        </p>
      ))}
    </div>
  );
}

function Commissions({ service: s }: { service: ServiceRow }) {
  if (!s.commissions.length) return <span className="text-xs text-muted-foreground">Chưa đặt</span>;
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {s.commissions.map((c) => (
        <span key={c.position} className="inline-flex items-center gap-1">
          <span className={cn("size-2 rounded-full", POSITION_STYLE[c.position].dot)} />
          {POSITION_LABEL[c.position]} <b className="tabular-nums">{c.ratePercent}%</b>
        </span>
      ))}
    </div>
  );
}

function StatusText({ active }: { active: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", active ? "text-emerald-700" : "text-stone-500")}>
      <span className={cn("size-2 rounded-full", active ? "bg-emerald-500" : "bg-stone-400")} />
      {active ? "Đang phục vụ" : "Tạm ngưng"}
    </span>
  );
}
