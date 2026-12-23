"use client";

import { useEffect, useState, useTransition } from "react";
import { PackagePlus } from "lucide-react";
import type { BranchOption } from "@/components/dashboard/branch-price-fields";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ALL_BRANCHES, STOCK_MOVEMENT_LABEL } from "@/lib/catalog";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { changeStock, getStockHistory } from "./actions";
import type { ProductRow, StockHistoryRow } from "./types";

type Mode = "RECEIVE" | "COUNT";
type Props = { product: ProductRow; branches: BranchOption[]; canUseAll: boolean; initialBranch: string; onCancel: () => void; onDone: (message: string) => void };

// Nhập hàng hoặc kiểm kho cho một sản phẩm, kèm 20 lần thay đổi gần nhất
export function StockSheet({ product, branches, canUseAll, initialBranch, onCancel, onDone }: Props) {
  const [mode, setMode] = useState<Mode>("RECEIVE");
  const [branchId, setBranchId] = useState(initialBranch);
  const [quantity, setQuantity] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [history, setHistory] = useState<StockHistoryRow[] | "error" | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let alive = true;
    getStockHistory(product.id).then(
      (rows) => alive && setHistory(rows),
      () => alive && setHistory("error"),
    );
    return () => {
      alive = false;
    };
  }, [product.id]);

  const all = branchId === ALL_BRANCHES;
  const stockAt = (id: string) => product.stocks.find((s) => s.branchId === id)?.quantity ?? 0;
  const current = stockAt(branchId);
  const after = quantity === null ? null : mode === "RECEIVE" ? current + quantity : quantity;

  function submit() {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await changeStock({ productId: product.id, branchId, type: mode, quantity: quantity as number, note });
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  }

  return (
    <SheetForm
      icon={PackagePlus}
      title={mode === "RECEIVE" ? "Nhập hàng" : "Kiểm kho"}
      subtitle={product.name}
      error={serverError}
      pending={pending}
      submitLabel={mode === "RECEIVE" ? "Nhập vào kho" : "Lưu số thực tế"}
      onCancel={onCancel}
      onSubmit={submit}
    >
      <Tabs value={mode} onValueChange={(v) => {
          setMode(v as Mode);
          if (v === "COUNT" && all) setBranchId(""); // kiểm kho phải đếm từng nơi
        }}>
        <TabsList>
          <TabsTrigger value="RECEIVE">Nhập hàng</TabsTrigger>
          <TabsTrigger value="COUNT">Kiểm kho</TabsTrigger>
        </TabsList>
      </Tabs>
      <FormField label="Chi nhánh" htmlFor="branch" error={errors.branchId}>
        {canUseAll ? (
          <SimpleSelect
            id="branch"
            value={branchId}
            onValueChange={setBranchId}
            options={[
              ...(mode === "RECEIVE" && branches.length > 1 ? [{ value: ALL_BRANCHES, label: "Tất cả chi nhánh" }] : []),
              ...branches.map((b) => ({ value: b.id, label: b.name })),
            ]}
            placeholder="Chọn chi nhánh"
            className="h-9"
          />
        ) : (
          <Input id="branch" value={branches[0]?.name ?? "Chi nhánh đang tạm đóng"} readOnly className="h-9 bg-muted" />
        )}
      </FormField>
      <FormField
        label={all ? "Số lượng nhập cho mỗi chi nhánh" : mode === "RECEIVE" ? "Số lượng nhập thêm" : "Số đếm được thực tế"}
        htmlFor="quantity"
        error={errors.quantity}
        hint={
          all ? (
            <span className="block space-y-0.5 tabular-nums">
              {branches.map((b) => (
                <span key={b.id} className="flex justify-between gap-3">
                  <span>{b.name}</span>
                  <span className="shrink-0">
                    {stockAt(b.id)}
                    {quantity !== null && (
                      <>
                        {" → "}
                        <b className="text-foreground">{stockAt(b.id) + quantity}</b>
                      </>
                    )}
                  </span>
                </span>
              ))}
              {quantity !== null && (
                <b className="block pt-1 text-foreground">
                  Tổng nhập {quantity} x {branches.length} = {quantity * branches.length} cái
                </b>
              )}
            </span>
          ) : (
            branchId && (
              <>
                Trong kho đang có <b className="tabular-nums">{current}</b>
                {after !== null && (
                  <>
                    {" "}
                    → sau khi lưu còn <b className="text-foreground tabular-nums">{after}</b>
                  </>
                )}
              </>
            )
          )
        }
      >
        <NumberInput id="quantity" value={quantity} onChange={setQuantity} max={100_000} suffix="cái" className="pr-11" aria-invalid={!!errors.quantity} />
      </FormField>
      <FormField label="Ghi chú" htmlFor="note" error={errors.note}>
        <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === "RECEIVE" ? "Nhà cung cấp, số hóa đơn…" : "Lý do lệch: vỡ, dùng thử…"} className="h-9" />
      </FormField>

      <section className="space-y-2">
        <h3 className="text-sm font-medium">Lịch sử kho</h3>
        {history === null ? (
          <p className="text-sm text-muted-foreground">Đang tải…</p>
        ) : history === "error" ? (
          <p className="text-sm text-destructive">Chưa tải được lịch sử.</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có lần nhập nào.</p>
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p>
                    {STOCK_MOVEMENT_LABEL[h.type]} · <span className="text-muted-foreground">{h.branchName}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{[formatDateTime(h.createdAt), h.byName, h.note].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className={cn("font-medium", h.change > 0 && "text-emerald-700", h.change < 0 && "text-red-700")}>
                    {h.change > 0 ? "+" : ""}
                    {h.change}
                  </p>
                  <p className="text-xs text-muted-foreground">còn {h.balance}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </SheetForm>
  );
}
