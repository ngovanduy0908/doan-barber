"use client";

import { useState, useTransition } from "react";
import { Package } from "lucide-react";
import { BranchPriceFields, fromDraft, toDraft, type BranchOption } from "@/components/dashboard/branch-price-fields";
import { SheetForm } from "@/components/dashboard/form-sheet";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { PRODUCT_CATEGORY } from "@/lib/catalog";
import { vnd } from "@/lib/format";
import type { ProductCategory } from "@/generated/prisma/enums";
import { saveProduct } from "./actions";
import type { ProductRow } from "./types";

const CATEGORY_OPTIONS = (Object.keys(PRODUCT_CATEGORY) as ProductCategory[]).map((c) => ({ value: c, label: PRODUCT_CATEGORY[c].label }));

type Props = { product: ProductRow | null; branches: BranchOption[]; onCancel: () => void; onDone: (message: string) => void };

export function ProductForm({ product, branches, onCancel, onDone }: Props) {
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState<ProductCategory>(product?.category ?? "WAX");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [price, setPrice] = useState(product?.price ?? null);
  const [costPrice, setCostPrice] = useState(product?.costPrice ?? null);
  const [commission, setCommission] = useState<number | null>(product?.commissionPercent ?? 10);
  const [lowStockAt, setLowStockAt] = useState<number | null>(product?.lowStockAt ?? 3);
  const [branchPrices, setBranchPrices] = useState(() => toDraft(product?.branchPrices ?? []));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const sellerGets = price ? Math.round((price * (commission ?? 0)) / 100) : 0;
  const profit = price && costPrice ? price - costPrice - sellerGets : null;

  function submit() {
    setErrors({});
    setServerError(null);
    startTransition(async () => {
      const r = await saveProduct(product?.id ?? null, {
        name,
        category,
        brand,
        price: price as number, // để trống thì server báo "Nhập giá"
        costPrice,
        commissionPercent: commission ?? 0,
        lowStockAt: lowStockAt ?? 0,
        branchPrices: fromDraft(branchPrices),
      });
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      setErrors(r.fieldErrors ?? {});
    });
  }

  return (
    <SheetForm
      icon={Package}
      title={product ? "Sửa sản phẩm" : "Thêm sản phẩm"}
      subtitle={name.trim() || "Điền thông tin bên dưới"}
      error={serverError}
      pending={pending}
      submitLabel={product ? "Lưu thay đổi" : "Thêm sản phẩm"}
      onCancel={onCancel}
      onSubmit={submit}
    >
      <FormField label="Tên sản phẩm" htmlFor="name" error={errors.name} required>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sáp Gatsby" aria-invalid={!!errors.name} className="h-9" autoFocus />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nhóm" htmlFor="category" error={errors.category}>
          <SimpleSelect id="category" value={category} onValueChange={(v) => setCategory(v as ProductCategory)} options={CATEGORY_OPTIONS} className="h-9" />
        </FormField>
        <FormField label="Hãng" htmlFor="brand" error={errors.brand}>
          <Input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Gatsby" className="h-9" />
        </FormField>
        <FormField label="Giá bán chung" htmlFor="price" error={errors.price} required>
          <NumberInput id="price" value={price} onChange={setPrice} placeholder="250.000" suffix="đ" aria-invalid={!!errors.price} />
        </FormField>
        <FormField label="Giá nhập" htmlFor="cost" error={errors.costPrice} hint="Chỉ Admin thấy">
          <NumberInput id="cost" value={costPrice} onChange={setCostPrice} suffix="đ" aria-invalid={!!errors.costPrice} />
        </FormField>
        <FormField label="Hoa hồng người bán" htmlFor="commission" error={errors.commissionPercent} hint={sellerGets ? `≈ ${vnd.format(sellerGets)} mỗi cái` : undefined}>
          <NumberInput id="commission" value={commission} onChange={setCommission} max={100} suffix="%" aria-invalid={!!errors.commissionPercent} />
        </FormField>
        <FormField label="Báo sắp hết khi còn" htmlFor="low" error={errors.lowStockAt} hint="Tính riêng từng chi nhánh">
          <NumberInput id="low" value={lowStockAt} onChange={setLowStockAt} max={9999} suffix="cái" className="pr-11" aria-invalid={!!errors.lowStockAt} />
        </FormField>
      </div>
      {profit !== null && (
        <p className={profit < 0 ? "rounded-lg bg-red-50 p-3 text-sm text-red-900" : "rounded-lg bg-muted p-3 text-sm"}>
          {profit < 0 ? "Đang lỗ" : "Lãi"} <b className="tabular-nums">{vnd.format(Math.abs(profit))}</b> mỗi cái sau khi trừ giá nhập và hoa hồng.
        </p>
      )}
      <BranchPriceFields branches={branches} commonPrice={price} value={branchPrices} onChange={setBranchPrices} error={errors.branchPrices} />
    </SheetForm>
  );
}
