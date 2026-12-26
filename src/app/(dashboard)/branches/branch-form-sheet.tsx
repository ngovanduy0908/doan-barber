"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertCircle, Info, Loader2, Phone, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { NumberInput } from "@/components/ui/number-input";
import { SearchSelect } from "@/components/ui/search-select";
import { formatPhone } from "@/lib/format";
import { createBranch, updateBranch } from "./actions";
import { LocationPicker } from "./location-picker";
import type { BranchRow } from "./types";
import { useDivisions } from "./use-divisions";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branch: BranchRow | null; // null = thêm mới
  ownerPhone: string | null; // số chủ chuỗi
  onSaved: (message: string) => void;
};

export function BranchFormSheet({ open, onOpenChange, branch, ownerPhone, onSaved }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-lg">
        {open && (
          <BranchForm
            key={branch?.id ?? "new"}
            branch={branch}
            ownerPhone={ownerPhone}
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

const HCM_CODE = 79;

function BranchForm({
  branch,
  ownerPhone,
  onCancel,
  onDone,
}: {
  branch: BranchRow | null;
  ownerPhone: string | null;
  onCancel: () => void;
  onDone: (msg: string) => void;
}) {
  const isEdit = !!branch;
  const [name, setName] = useState(branch?.name ?? "Đoàn Barber - ");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [provinceCode, setProvinceCode] = useState(branch?.provinceCode ?? null);
  const [wardCode, setWardCode] = useState(branch?.wardCode ?? null);
  const [location, setLocation] = useState(branch?.location ?? null);
  const [checkInRadius, setCheckInRadius] = useState<number | null>(branch?.checkInRadius ?? 100);
  const divisions = useDivisions();
  const province = divisions?.find((p) => p.code === provinceCode);
  const ward = province?.wards.find((w) => w.code === wardCode);
  const provinceOptions = useMemo(
    () => (divisions ?? []).map((p) => ({ value: p.code, label: p.name, keywords: p.code === HCM_CODE ? "tphcm tp.hcm hcm sai gon" : undefined })),
    [divisions],
  );
  const wardOptions = useMemo(() => (province?.wards ?? []).map((w) => ({ value: w.code, label: w.name })), [province]);
  const [openTime, setOpenTime] = useState(branch?.openTime ?? "08:00");
  const [closeTime, setCloseTime] = useState(branch?.closeTime ?? "21:00");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const clearError = (key: string) => setErrors((e) => ({ ...e, [key]: "" }));

  function validate() {
    const e: Record<string, string> = {};
    if (name.trim().length < 2) e.name = "Nhập tên chi nhánh (ít nhất 2 ký tự)";
    if (provinceCode !== null && wardCode === null) e.wardCode = "Chọn xã / phường";
    if (!checkInRadius || checkInRadius < 30 || checkInRadius > 500) e.checkInRadius = "Từ 30 đến 500 m";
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
    const data = { name: name.trim(), address: address.trim(), provinceCode, wardCode, location, checkInRadius: checkInRadius ?? 0, openTime, closeTime };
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

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tỉnh / thành phố" htmlFor="province" error={errors.provinceCode}>
            <SearchSelect
              id="province"
              value={provinceCode}
              onValueChange={(v) => {
                if (v === provinceCode) return;
                setProvinceCode(v);
                setWardCode(null);
                clearError("wardCode");
              }}
              options={provinceOptions}
              placeholder={divisions ? "Gõ để tìm" : "Đang tải…"}
              invalid={!!errors.provinceCode}
              disabled={!divisions}
            />
          </Field>
          <Field label="Xã / phường" htmlFor="ward" error={errors.wardCode}>
            <SearchSelect
              key={provinceCode ?? "none"}
              id="ward"
              value={wardCode}
              onValueChange={(v) => {
                setWardCode(v);
                clearError("wardCode");
              }}
              options={wardOptions}
              placeholder={province ? "Gõ để tìm" : "Chọn tỉnh trước"}
              invalid={!!errors.wardCode}
              disabled={!province}
            />
          </Field>
        </div>
        <Field label="Số nhà, tên đường" htmlFor="address" error={errors.address}>
          <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="42 Đàm Quang Trung" className="h-9" />
        </Field>

        <div className="space-y-1.5">
          <Label>Vị trí trên bản đồ</Label>
          <LocationPicker
            value={location}
            onChange={setLocation}
            street={address.trim()}
            ward={ward?.name ?? ""}
            province={province?.name ?? ""}
          />
          {errors.location && <p className="text-xs text-destructive">{errors.location}</p>}
        </div>

        <Field label="Bán kính chấm công" htmlFor="checkInRadius" error={errors.checkInRadius} hint="Nhân viên đứng cách ghim trong khoảng này mới vào ca, ra ca được. Định vị trong nhà hay lệch 20 đến 50 m, nên để khoảng 100 m rồi siết dần.">
          <NumberInput id="checkInRadius" value={checkInRadius} onChange={setCheckInRadius} max={500} suffix="m" aria-invalid={!!errors.checkInRadius} />
        </Field>

        <div className="space-y-1.5">
          <Label>Số điện thoại</Label>
          <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3 text-sm">
            {(branch?.managerPhones ?? []).map((m) => (
              <PhoneLine key={m.phone} phone={m.phone} label={`Hotline · ${m.name}`} />
            ))}
            {ownerPhone ? <PhoneLine phone={ownerPhone} label="Chủ chuỗi" /> : <p className="text-muted-foreground">Tài khoản chủ chuỗi chưa có số điện thoại.</p>}
          </div>
          <p className="text-xs text-muted-foreground">Số lấy tự động. Khi chi nhánh có quản lý, số của quản lý sẽ thành hotline.</p>
        </div>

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
            <p className="text-xs text-muted-foreground">Dùng để nhận lịch hẹn. Giờ làm của nhân viên đặt ở trang Ca làm & điều động.</p>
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

function PhoneLine({ phone, label }: { phone: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Phone className="size-4 shrink-0 text-muted-foreground" />
      <span className="font-medium tabular-nums">{formatPhone(phone)}</span>
      <span className="min-w-0 truncate text-xs text-muted-foreground">{label}</span>
    </div>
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
