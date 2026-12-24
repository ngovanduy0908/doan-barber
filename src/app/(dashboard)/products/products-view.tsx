"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, MoreHorizontal, Package, PackagePlus, PackageX, Pencil, Plus, Power, PowerOff, Search, Trash2 } from "lucide-react";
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
import { priceAt, PRODUCT_CATEGORY } from "@/lib/catalog";
import { vnd } from "@/lib/format";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import type { ProductCategory } from "@/generated/prisma/enums";
import { deleteProduct, setProductActive } from "./actions";
import { ProductForm } from "./product-form";
import { StockSheet } from "./stock-sheet";
import type { ProductRow } from "./types";

const ALL = "all";
const PAGE_SIZES = [5, 10, 20, 50];
type Confirm = { kind: "stop" | "delete"; product: ProductRow } | null;
type Panel = { kind: "form"; product: ProductRow | null } | { kind: "stock"; product: ProductRow } | null;
type StockState = "none" | "low" | "ok"; // chưa nhập / sắp hết hoặc hết / đủ

// Tồn kho ở chi nhánh đang xem; xem tất cả thì cộng lại, một nơi sắp hết cũng tính là sắp hết
function stockOf(p: ProductRow, branch: string): { total: number; state: StockState } {
  const rows = branch === ALL ? p.stocks : p.stocks.filter((s) => s.branchId === branch);
  if (!rows.length) return { total: 0, state: "none" };
  return { total: rows.reduce((n, s) => n + s.quantity, 0), state: rows.some((s) => s.quantity <= p.lowStockAt) ? "low" : "ok" };
}

export function ProductsView({ products, branches, canEdit, lowOnly }: { products: ProductRow[]; branches: BranchOption[]; canEdit: boolean; lowOnly: boolean }) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState(ALL);
  const [status, setStatus] = useState(lowOnly ? "low" : ALL); // all | low | none | stopped
  const [branch, setBranch] = useState(canEdit ? ALL : (branches[0]?.id ?? ALL));
  const [panel, setPanel] = useState<Panel>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const term = plainText(q);
    return products.filter(
      (p) =>
        (!term || plainText(`${p.name} ${p.brand ?? ""}`).includes(term)) &&
        (category === ALL || p.category === category) &&
        (status === ALL || (status === "stopped" ? !p.isActive : p.isActive && stockOf(p, branch).state === status)),
    );
  }, [products, q, category, status, branch]);
  const { pageItems, paging } = usePagination(filtered, {
    storageKey: "products",
    filterKey: [q, category, status, branch].join("|"),
    sizes: PAGE_SIZES,
  });

  const selling = products.filter((p) => p.isActive);
  const countState = (state: StockState) => selling.filter((p) => stockOf(p, branch).state === state).length;
  const hasFilter = !!q || category !== ALL || status !== ALL;
  const clearFilters = () => {
    setQ("");
    setCategory(ALL);
    setStatus(ALL);
  };

  function run(action: () => ReturnType<typeof deleteProduct>) {
    startTransition(async () => {
      const r = await action();
      setConfirm(null);
      setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
    });
  }
  const done = (text: string) => {
    setPanel(null);
    setNotice({ tone: "success", text });
  };

  const actions = (p: ProductRow) => (
    <div className="flex items-center justify-end gap-1">
      <Button variant="outline" size="sm" className="h-8" onClick={() => setPanel({ kind: "stock", product: p })}>
        <PackagePlus className="size-4" /> Nhập / kiểm
      </Button>
      {canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-8" aria-label={`Thao tác với ${p.name}`} />}>
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={() => setPanel({ kind: "form", product: p })}>
              <Pencil /> Sửa
            </DropdownMenuItem>
            {p.isActive ? (
              <DropdownMenuItem onClick={() => setConfirm({ kind: "stop", product: p })}>
                <PowerOff /> Ngưng bán
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => run(() => setProductActive(p.id, true))}>
                <Power /> Bán lại
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setConfirm({ kind: "delete", product: p })}>
              <Trash2 /> Xóa
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6 fit:h-[calc(100svh-3.5rem)]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sản phẩm & kho</h1>
          <p className="text-muted-foreground">
            {canEdit ? "Hàng bán lẻ, giá bán và số lượng ở từng chi nhánh." : `Hàng bán lẻ và tồn kho tại ${branches[0]?.name ?? "chi nhánh của bạn"}.`}
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => setPanel({ kind: "form", product: null })} className="h-10 gap-2 px-4 shadow-sm shadow-primary/30">
            <Plus className="size-4" /> Thêm sản phẩm
          </Button>
        )}
      </div>

      <NoticeBanner notice={notice} onClose={() => setNotice(null)} />

      <FilterStats
        selected={q || category !== ALL ? null : status}
        onSelect={(key) => {
          clearFilters();
          setStatus(key);
        }}
        stats={[
          { key: ALL, label: "Đang bán", value: selling.length, icon: Package, tone: "text-foreground" },
          { key: "low", label: "Sắp hết, hết hàng", value: countState("low"), icon: AlertTriangle, tone: "text-red-600" },
          { key: "none", label: "Chưa nhập kho", value: countState("none"), icon: PackageX, tone: "text-amber-600" },
          { key: "stopped", label: "Ngưng bán", value: products.length - selling.length, icon: PowerOff, tone: "text-stone-500" },
        ]}
      />

      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0 fit:min-h-104 fit:flex-1">
        <div className="flex shrink-0 flex-col gap-3 border-b p-3 sm:p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, hãng…" aria-label="Tìm sản phẩm" className="h-9 pl-9" />
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:flex">
            {canEdit && (
              <SimpleSelect
                value={branch}
                onValueChange={setBranch}
                className="h-9 lg:w-56"
                options={[{ value: ALL, label: "Tất cả chi nhánh" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
              />
            )}
            <SimpleSelect
              value={category}
              onValueChange={setCategory}
              className="h-9 lg:w-44"
              options={[
                { value: ALL, label: "Mọi nhóm" },
                ...(Object.keys(PRODUCT_CATEGORY) as ProductCategory[]).map((c) => ({ value: c, label: PRODUCT_CATEGORY[c].label })),
              ]}
            />
          </div>
        </div>

        {pageItems.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <p className="font-medium">{hasFilter ? "Không có sản phẩm nào khớp bộ lọc" : "Chưa có sản phẩm nào"}</p>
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
                    <TableHead className="pl-4">Sản phẩm</TableHead>
                    <TableHead className="text-right">Giá bán</TableHead>
                    {canEdit && <TableHead className="text-right">Giá nhập</TableHead>}
                    <TableHead className="text-right">Hoa hồng</TableHead>
                    <TableHead className="pl-6">Tồn kho</TableHead>
                    <TableHead className="pr-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((p) => (
                    <TableRow key={p.id} className={cn(!p.isActive && "opacity-60")}>
                      <TableCell className="pl-4">
                        <ProductName product={p} />
                      </TableCell>
                      <TableCell className="text-right">
                        <PriceText product={p} branch={branch} />
                      </TableCell>
                      {canEdit && (
                        <TableCell className="text-right tabular-nums">
                          {p.costPrice ? vnd.format(p.costPrice) : <span className="text-xs text-muted-foreground">Chưa nhập</span>}
                        </TableCell>
                      )}
                      <TableCell className="text-right tabular-nums">{p.commissionPercent}%</TableCell>
                      <TableCell className="pl-6">
                        <StockText product={p} branch={branch} branches={branches} />
                      </TableCell>
                      <TableCell className="pr-4">{actions(p)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y md:hidden">
              {pageItems.map((p) => (
                <li key={p.id} className={cn("space-y-3 p-3", !p.isActive && "opacity-60")}>
                  <div className="flex items-start justify-between gap-2">
                    <ProductName product={p} />
                    <PriceText product={p} branch={branch} />
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <StockText product={p} branch={branch} branches={branches} />
                    {actions(p)}
                  </div>
                </li>
              ))}
            </ul>
            <PaginationBar {...paging} unit="sản phẩm" />
          </>
        )}
      </Card>

      <Sheet open={!!panel} onOpenChange={(o) => !o && setPanel(null)}>
        <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-lg">
          {panel?.kind === "form" && (
            <ProductForm key={panel.product?.id ?? "new"} product={panel.product} branches={branches} onCancel={() => setPanel(null)} onDone={done} />
          )}
          {panel?.kind === "stock" && (
            <StockSheet
              key={panel.product.id}
              product={panel.product}
              branches={branches}
              canUseAll={canEdit}
              initialBranch={branch !== ALL ? branch : branches.length === 1 ? branches[0].id : ""}
              onCancel={() => setPanel(null)}
              onDone={done}
            />
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        copy={confirm && confirmCopy(confirm)}
        pending={pending}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && run(() => (confirm.kind === "delete" ? deleteProduct(confirm.product.id) : setProductActive(confirm.product.id, false)))}
      />
    </div>
  );
}

function confirmCopy({ kind, product }: NonNullable<Confirm>): ConfirmCopy {
  return kind === "delete"
    ? {
        title: `Xóa hẳn ${product.name}?`,
        desc: "Chỉ xóa được sản phẩm chưa từng nhập kho, và không lấy lại được. Nếu đã nhập kho thì hãy dùng “Ngưng bán”.",
        cta: "Xóa sản phẩm",
        destructive: true,
      }
    : { title: `Ngưng bán ${product.name}?`, desc: "Sản phẩm sẽ không hiện khi tính tiền. Số trong kho vẫn được giữ, có thể bán lại bất cứ lúc nào.", cta: "Ngưng bán" };
}

function ProductName({ product: p }: { product: ProductRow }) {
  const c = PRODUCT_CATEGORY[p.category];
  return (
    <div className="flex items-center gap-3">
      <span className={cn("h-9 w-1 shrink-0 rounded-full", c.bar)} />
      <div>
        <p className="font-medium">{p.name}</p>
        <p className="text-xs text-muted-foreground">
          {[c.label, p.brand].filter(Boolean).join(" · ")}
          {!p.isActive && <b className="font-medium"> · Ngưng bán</b>}
        </p>
      </div>
    </div>
  );
}

function PriceText({ product: p, branch }: { product: ProductRow; branch: string }) {
  const price = priceAt(p, branch);
  const common = branch === ALL && p.branchPrices.length ? `${p.branchPrices.length} chi nhánh giá riêng` : null;
  const note = common ?? (price !== p.price ? `Giá chung ${vnd.format(p.price)}` : null);
  return (
    <div className="shrink-0 text-right">
      <p className="font-semibold tabular-nums">{vnd.format(price)}</p>
      {note && <p className="text-xs text-primary">{note}</p>}
    </div>
  );
}

function StockText({ product: p, branch, branches }: { product: ProductRow; branch: string; branches: BranchOption[] }) {
  const { total, state } = stockOf(p, branch);
  if (state === "none") return <span className="text-xs text-amber-700">Chưa nhập kho</span>;
  const nameOf = (id: string) => branches.find((b) => b.id === id)?.name.replace(/^Đoàn Barber - /, "") ?? "";
  return (
    <div>
      <p className="flex items-center gap-2">
        <b className="tabular-nums">{total}</b>
        {state === "low" && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-900">{total === 0 ? "Hết hàng" : "Sắp hết"}</span>}
      </p>
      {branch === ALL && p.stocks.length > 0 && branches.length > 1 && (
        <p className="text-xs whitespace-normal text-muted-foreground">{p.stocks.map((s) => `${nameOf(s.branchId)}: ${s.quantity}`).join(" · ")}</p>
      )}
    </div>
  );
}
