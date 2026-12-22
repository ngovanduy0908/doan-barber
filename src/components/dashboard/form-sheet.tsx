"use client";

import { AlertCircle, AlertTriangle, Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type Props = {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  error: string | null;
  /** Điều cần cân nhắc, vẫn cho lưu */
  warnings?: string[];
  pending: boolean;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
};

// Khung form trong ngăn kéo bên phải: đầu, thân cuộn, lỗi server, nút lưu
export function SheetForm({ icon: Icon, title, subtitle, error, warnings = [], pending, submitLabel, onCancel, onSubmit, children }: Props) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="flex h-full flex-col"
      noValidate
    >
      <SheetHeader className="border-b p-5">
        <div className="flex items-center gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-stone-900 text-primary">
            <Icon className="size-5" />
          </div>
          <div className="min-w-0">
            <SheetTitle className="text-lg">{title}</SheetTitle>
            <SheetDescription className="truncate">{subtitle}</SheetDescription>
          </div>
        </div>
      </SheetHeader>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">{children}</div>
      {error && (
        <div role="alert" className="mx-5 mb-3 flex gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
        </div>
      )}
      {warnings.length > 0 && (
        <div role="alert" className="mx-5 mb-3 flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <ul className="space-y-1">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <SheetFooter className="flex-row justify-end gap-2 border-t bg-muted/30 p-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Hủy
        </Button>
        <Button type="submit" className="min-w-28" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          {pending ? "Đang lưu…" : submitLabel}
        </Button>
      </SheetFooter>
    </form>
  );
}
