"use client";

import { useState, useTransition } from "react";
import { AlertCircle, AlertTriangle, Check, Copy, Eye, EyeOff, Info, Loader2, Mail, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { isEmail, normalizePhone } from "@/lib/phone";
import { POSITION_LABEL, ROLE_LABEL } from "@/lib/labels";
import type { Position, Role } from "@/generated/prisma/enums";
import { createStaff, updateStaff } from "./actions";
import { PositionBadge, StaffAvatar } from "./staff-badges";
import type { BranchOption, StaffRow } from "./types";

type AssignableRole = Exclude<Role, "ADMIN">;
const ROLE_HINT: Record<AssignableRole, string> = {
  STAFF: "Xem lịch, ca làm và hoa hồng của chính mình.",
  CASHIER: "Tính tiền, tạo hóa đơn, quản lý khách tại chi nhánh.",
  MANAGER: "Quản lý nhân viên, ca làm, báo cáo của chi nhánh.",
};
const BARBER_POSITIONS: Position[] = ["MAIN_BARBER", "ASSISTANT_BARBER"];
const NONE = "none";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: StaffRow | null; // null = thêm mới
  branches: BranchOption[];
  roles: AssignableRole[]; // quyền người đang dùng được phép gán (ADMIN là tài khoản cố định trong .env)
  onSaved: (message: string, warning?: string) => void;
};

export function StaffFormSheet({ open, onOpenChange, staff, branches, roles, onSaved }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 p-0 data-[side=right]:sm:max-w-lg">
        {open && (
          <StaffForm
            key={staff?.id ?? "new"}
            staff={staff}
            branches={branches}
            roles={roles}
            onCancel={() => onOpenChange(false)}
            onDone={(msg, warning) => {
              onOpenChange(false);
              onSaved(msg, warning);
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function StaffForm({
  staff,
  branches,
  roles,
  onCancel,
  onDone,
}: {
  staff: StaffRow | null;
  branches: BranchOption[];
  roles: AssignableRole[];
  onCancel: () => void;
  onDone: (msg: string, warning?: string) => void;
}) {
  const isEdit = !!staff;
  const [fullName, setFullName] = useState(staff?.fullName ?? "");
  const [phone, setPhone] = useState(staff?.phone ?? "");
  const [email, setEmail] = useState(staff?.email ?? "");
  const [role, setRole] = useState<AssignableRole>(staff && staff.role !== "ADMIN" ? staff.role : "STAFF");
  const [position, setPosition] = useState<string>(staff?.position ?? "MAIN_BARBER");
  const [level, setLevel] = useState<string>(staff?.level ? String(staff.level) : "1");
  const [branchId, setBranchId] = useState<string>(staff?.homeBranch?.id ?? branches[0]?.id ?? "");
  const [password, setPassword] = useState(() => (isEdit ? "" : generatePassword()));
  const [showPw, setShowPw] = useState(true);
  const [copied, setCopied] = useState(false);
  const [mustChange, setMustChange] = useState(true);
  const [sendEmail, setSendEmail] = useState(true);
  const [isActive, setIsActive] = useState(staff?.isActive ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const isBarber = BARBER_POSITIONS.includes(position as Position);
  const emailValid = isEmail(email.trim());
  const willEmail = !isEdit && emailValid && sendEmail;

  function validate() {
    const e: Record<string, string> = {};
    if (fullName.trim().length < 2) e.fullName = "Nhập họ tên (ít nhất 2 ký tự)";
    if (!phone.trim() && !email.trim()) e.contact = "Cần ít nhất số điện thoại hoặc email để đăng nhập";
    if (phone.trim() && !normalizePhone(phone)) e.phone = "Số điện thoại không hợp lệ (vd 0901 234 567)";
    if (email.trim() && !isEmail(email)) e.email = "Email không hợp lệ";
    if (!branchId) e.branchId = "Chọn chi nhánh gốc";
    if (!isEdit && !/^\d{6}$/.test(password)) e.password = "Mật khẩu tạm gồm đúng 6 chữ số";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setServerError(null);
    if (!validate()) return;
    const common = {
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      role,
      position: position === NONE ? null : (position as Position),
      level: isBarber ? Number(level) : null,
      homeBranchId: branchId,
    };
    startTransition(async () => {
      const r = isEdit
        ? await updateStaff({ ...common, id: staff.id, isActive })
        : await createStaff({ ...common, tempPassword: password, mustChangePassword: mustChange, sendEmail: willEmail });
      if (r.ok) return onDone(r.message, r.warning);
      setServerError(r.error);
      if (r.fieldErrors) setErrors(r.fieldErrors as Record<string, string>);
    });
  }

  async function copyPassword() {
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <form onSubmit={submit} className="flex h-full flex-col" noValidate>
      <SheetHeader className="border-b p-5">
        <div className="flex items-center gap-3">
          <StaffAvatar
            name={fullName || "?"}
            position={position === NONE ? null : (position as Position)}
            className="size-11 transition-colors"
          />
          <div className="min-w-0">
            <SheetTitle className="text-lg">{isEdit ? "Sửa thông tin nhân viên" : "Thêm nhân viên mới"}</SheetTitle>
            <SheetDescription className="truncate">
              {fullName ? (
                <span className="inline-flex items-center gap-2">
                  {fullName} {position !== NONE && <PositionBadge position={position as Position} />}
                </span>
              ) : (
                "Điền thông tin bên dưới"
              )}
            </SheetDescription>
          </div>
        </div>
      </SheetHeader>

      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        {/* ── Thông tin cơ bản ── */}
        <Section title="Thông tin cơ bản">
          <Field label="Họ và tên" htmlFor="fullName" error={errors.fullName} required>
            <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nguyễn Văn Tuấn" aria-invalid={!!errors.fullName} className="h-9" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Số điện thoại" htmlFor="phone" error={errors.phone}>
              <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0901 234 567" aria-invalid={!!errors.phone || !!errors.contact} className="h-9" />
            </Field>
            <Field label="Email" htmlFor="email" error={errors.email}>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ten@email.com" aria-invalid={!!errors.email || !!errors.contact} className="h-9" />
            </Field>
          </div>
          {errors.contact ? (
            <p className="-mt-2 text-xs text-destructive">{errors.contact}</p>
          ) : (
            <p className="-mt-2 text-xs text-muted-foreground">Nhân viên đăng nhập bằng số điện thoại hoặc email này.</p>
          )}
        </Section>

        {/* ── Công việc ── */}
        <Section title="Công việc">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Chức danh" htmlFor="position">
              <SimpleSelect
                id="position"
                value={position}
                onValueChange={setPosition}
                className="h-9"
                options={[
                  ...(Object.keys(POSITION_LABEL) as Position[]).map((p) => ({ value: p, label: POSITION_LABEL[p] })),
                  { value: NONE, label: "Không (chỉ quản lý / thu ngân)" },
                ]}
              />
            </Field>
            <Field label="Bậc thợ" htmlFor="level" hint={!isBarber ? "Chỉ áp dụng cho thợ chính / thợ phụ" : position === "MAIN_BARBER" ? "Khách chọn thợ bậc cao thì giá cộng thêm, xem Dịch vụ & giá" : undefined}>
              <SimpleSelect
                id="level"
                value={isBarber ? level : ""}
                onValueChange={setLevel}
                disabled={!isBarber}
                placeholder="—"
                className="h-9"
                options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: n === 5 ? "Bậc 5 (Senior)" : `Bậc ${n}` }))}
              />
            </Field>
          </div>

          <Field label="Chi nhánh gốc" htmlFor="branch" error={errors.branchId} required hint="Có thể điều động sang chi nhánh khác theo từng ca.">
            <SimpleSelect
              id="branch"
              value={branchId}
              onValueChange={setBranchId}
              invalid={!!errors.branchId}
              placeholder="Chọn chi nhánh"
              className="h-9"
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          </Field>

          <div className="space-y-2">
            <Label>Quyền trên hệ thống</Label>
            <div className={cn("grid gap-2", roles.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
              {roles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  aria-pressed={role === r}
                  className={cn(
                    "relative rounded-lg border p-3 text-left transition hover:border-primary/60",
                    role === r && "border-primary bg-primary/10 ring-2 ring-primary/20",
                  )}
                >
                  {role === r && <Check className="absolute top-2 right-2 size-4 text-primary" />}
                  <p className="text-sm font-medium">{ROLE_LABEL[r]}</p>
                  <p className="mt-1 text-xs leading-snug text-muted-foreground">{ROLE_HINT[r]}</p>
                </button>
              ))}
            </div>
            {errors.role && <p className="text-xs text-destructive">{errors.role}</p>}
          </div>
        </Section>

        {/* ── Đăng nhập ── */}
        <Section title="Đăng nhập">
          {isEdit ? (
            <div className="flex gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" />
              Muốn cấp lại mật khẩu, dùng “Đặt lại mật khẩu” trong menu ⋯ của nhân viên.
            </div>
          ) : (
            <Field label="Mật khẩu tạm" htmlFor="password" error={errors.password} required hint={willEmail ? "Mật khẩu sẽ được gửi vào email bên dưới. Có thể gửi thêm qua Zalo." : "Gửi mật khẩu này cho nhân viên qua Zalo."}>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input
                    id="password"
                    type={showPw ? "text" : "password"}
                    value={password}
                    inputMode="numeric"
                    maxLength={6}
                    onChange={(e) => setPassword(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    aria-invalid={!!errors.password}
                    className="h-9 pr-9 font-mono text-base tracking-[0.4em]"
                  />
                  <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Ẩn" : "Hiện"} className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <Button type="button" variant="outline" size="icon" className="size-9" onClick={() => setPassword(generatePassword())} aria-label="Tạo mật khẩu khác">
                  <RefreshCw className="size-4" />
                </Button>
                <Button type="button" variant="outline" size="icon" className="size-9" onClick={copyPassword} aria-label="Sao chép">
                  {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
                </Button>
              </div>
            </Field>
          )}

          {!isEdit && (
            <label
              htmlFor="sendEmail"
              className={cn(
                "flex items-start justify-between gap-4 rounded-lg border p-3",
                emailValid ? "cursor-pointer hover:bg-muted/40" : "cursor-not-allowed opacity-60",
              )}
            >
              <span className="flex gap-2.5">
                <Mail className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>
                  <span className="block text-sm font-medium">Gửi mật khẩu tạm qua email</span>
                  <span className="block text-xs break-all text-muted-foreground">
                    {emailValid ? <>Gửi tới <b className="text-foreground">{email.trim().toLowerCase()}</b> kèm link đăng nhập.</> : "Điền email của nhân viên ở trên để bật."}
                  </span>
                </span>
              </span>
              <Switch id="sendEmail" checked={emailValid && sendEmail} disabled={!emailValid} onCheckedChange={(v) => setSendEmail(!!v)} className="mt-1" />
            </label>
          )}
          {!isEdit && (
            <SwitchRow
              id="mustChange"
              checked={mustChange}
              onChange={setMustChange}
              title="Bắt đổi mật khẩu ở lần đăng nhập đầu"
              desc="Khuyên dùng: chỉ nhân viên biết mật khẩu của mình."
            />
          )}
          {!isEdit && !mustChange && (
            <div role="alert" className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                Nhân viên sẽ dùng <b>mật khẩu 6 số này lâu dài</b>, kém an toàn. Người tạo cũng biết mật khẩu nên khó xác định ai đã thao tác. Chỉ nên tắt cho tài khoản dùng chung (vd máy quầy).
                {willEmail && <> Mật khẩu cũng sẽ <b>nằm mãi trong hộp thư</b> của nhân viên.</>}
              </span>
            </div>
          )}
          {isEdit && (
            <SwitchRow
              id="isActive"
              checked={isActive}
              onChange={setIsActive}
              title="Đang làm việc"
              desc="Tắt để khóa tài khoản (nghỉ việc). Dữ liệu cũ vẫn được giữ."
            />
          )}
        </Section>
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
          {pending ? "Đang lưu…" : isEdit ? "Lưu thay đổi" : "Thêm nhân viên"}
        </Button>
      </SheetFooter>
    </form>
  );
}

// ───────────────────────── Thành phần nhỏ ─────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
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

function SwitchRow({ id, checked, onChange, title, desc }: { id: string; checked: boolean; onChange: (v: boolean) => void; title: string; desc: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border p-3 hover:bg-muted/40">
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{desc}</span>
      </span>
      <Switch id={id} checked={checked} onCheckedChange={(v) => onChange(!!v)} className="mt-1" />
    </label>
  );
}

// Mật khẩu tạm: 6 chữ số ngẫu nhiên (dễ đọc qua điện thoại / Zalo).
// Nhân viên bắt buộc đổi mật khẩu riêng ở lần đăng nhập đầu.
function generatePassword() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, "0");
}
