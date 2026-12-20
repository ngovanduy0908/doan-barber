"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Info, Loader2, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { normalizeShopPhone } from "@/lib/phone";
import { createBranch, updateBranch } from "./actions";
import type { BranchRow } from "./types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branch: BranchRow | null; // null = thêm mới
  onSaved: (message: string) => void;
};

export function BranchFormSheet({ open, onOpenChange, branch, onSaved }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-md">
        {open && (
          <BranchForm
            key={branch?.id ?? "new"}
            branch={branch}
            onCancel={() => onOpenChange(false)}
            onDone={(msg) => {
              onOpenChange(false);
              onSaved(msg);
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function BranchForm({ branch, onCancel, onDone }: { branch: BranchRow | null; onCancel: () => void; onDone: (msg: string) => void }) {
  const isEdit = !!branch;
  const [name, setName] = useState(branch?.name ?? "Đoàn Barber - ");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [phone, setPhone] = useState(branch?.phone ?? "");
  const [openTime, setOpenTime] = useState(branch?.openTime ?? "08:00");
  const [closeTime, setCloseTime] = useState(branch?.closeTime ?? "21:00");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function validate() {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "Nhập tên chi nhánh (ít nhất 2 ký tự)";
    if (phone.trim() && !normalizeShopPhone(phone)) e.phone = "Số không hợp lệ (vd 0901 234 567 hoặc 028 3812 3456)";
    if (!openTime) e.openTime = "Chọn giờ mở cửa";
    if (!closeTime) e.closeTime = "Chọn giờ đóng cửa";
    else if (openTime && closeTime <= openTime) e.closeTime = "Giờ đóng cửa phải sau giờ mở cửa";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setServerError(null);
    if (!validate()) return;
    const data = { name: name.trim(), address: address.trim(), phone: phone.trim(), openTime, closeTime };
    startTransition(async () => {
      const r = isEdit ? await updateBranch(branch.id, data) : await createBranch(data);
      if (r.ok) return onDone(r.message);
      setServerError(r.error);
      if (r.fieldErrors) setErrors(r.fieldErrors as Record<string, string>);
    });
  }

  return (
    <form onSubmit={submit} className="flex h-full flex-col" noValidate>
      <SheetHeader className="border-b p-5">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-stone-900 text-primary">
            <Store className="size-5" />
          </div>
          <div className="min-w-0">
            <SheetTitle className="text-lg">{isEdit ? "Sửa chi nhánh" : "Thêm chi nhánh mới"}</SheetTitle>
            <SheetDescription className="truncate">{name.trim() || "Điền thông tin bên dưới"}</SheetDescription>
          </div>
        </div>
      </SheetHeader>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        <Field label="Tên chi nhánh" htmlFor="name" error={errors.name} required hint="Tên hiện trên hóa đơn, lịch hẹn và trang Nhân viên.">
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Đoàn Barber - Quận 3" aria-invalid={!!errors.name} className="h-9" autoFocus />
        </Field>
        <Field label="Địa chỉ" htmlFor="address" error={errors.address}>
          <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="123 Lê Lợi, Phường Bến Thành, TP.HCM" className="h-9" />
        </Field>
        <Field label="Số điện thoại cửa hàng" htmlFor="phone" error={errors.phone}>
          <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0901 234 567" aria-invalid={!!errors.phone} className="h-9" />
        </Field>

        <div className="space-y-1.5">
          <Label>
            Giờ mở cửa<span className="text-destructive">*</span>
          </Label>
          <div className="flex items-center gap-2">
            <Input type="time" aria-label="Giờ mở cửa" value={openTime} onChange={(e) => setOpenTime(e.target.value)} aria-invalid={!!errors.openTime} className="h-9 tabular-nums" />
            <span className="text-muted-foreground">đến</span>
            <Input type="time" aria-label="Giờ đóng cửa" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} aria-invalid={!!errors.closeTime} className="h-9 tabular-nums" />
          </div>
          {errors.openTime || errors.closeTime ? (
            <p className="text-xs text-destructive">{errors.openTime ?? errors.closeTime}</p>
          ) : (
            <p className="text-xs text-muted-foreground">Dùng để xếp ca làm và nhận lịch hẹn.</p>
          )}
        </div>

        {!isEdit && (
          <div className="flex gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" />
            <span>
              Tạo xong, vào trang <b>Nhân viên</b> để thêm người với chi nhánh gốc là chi nhánh này, và gán quyền <b>Quản lý</b> cho người phụ trách.
            </span>
          </div>
        )}
      </div>

      {serverError && (
        <div role="alert" className="mx-5 mb-3 flex gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {serverError}
        </div>
      )}
      <SheetFooter className="flex-row justify-end gap-2 border-t bg-muted/30 p-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Hủy
        </Button>
        <Button type="submit" className="min-w-28" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          {pending ? "Đang lưu…" : isEdit ? "Lưu thay đổi" : "Thêm chi nhánh"}
        </Button>
      </SheetFooter>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>
        {label}
        {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
