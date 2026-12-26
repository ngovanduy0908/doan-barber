"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertCircle,
  CalendarRange,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  AlertTriangle,
  KeyRound,
  Lock,
  LockOpen,
  Mail,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Scissors,
  Search,
  ShowerHead,
  Sparkles,
  UserRoundX,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { usePagination } from "@/hooks/use-pagination";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { formatDateTime, formatPhone } from "@/lib/format";
import { POSITION_LABEL, ROLE_LABEL } from "@/lib/labels";
import { assignableRoles, canManage } from "@/lib/permissions";
import type { Position, Role } from "@/generated/prisma/enums";
import { resetStaffPassword, setStaffActive, type ResetResult } from "./actions";
import { PositionBadge, RoleBadge, StaffAvatar, StatusBadge } from "./staff-badges";
import { StaffFormSheet } from "./staff-form-sheet";
import type { BranchOption, StaffRow, Viewer } from "./types";

type StatusFilter = "all" | "active" | "locked";
type ConfirmAction = { kind: "lock" | "unlock" | "reset"; staff: StaffRow } | null;
type Notice = { tone: "success" | "error" | "warning"; text: string } | null;

const ALL = "all";
const PAGE_SIZES = [5, 10, 20, 50];

export function StaffView({
  staff,
  branches,
  viewer,
  initialBranch,
}: {
  staff: StaffRow[];
  branches: BranchOption[];
  viewer: Viewer;
  initialBranch?: string;
}) {
  // ── Bộ lọc ──
  const [q, setQ] = useState("");
  const [branch, setBranch] = useState(initialBranch ?? ALL);
  const [position, setPosition] = useState(ALL);
  const [role, setRole] = useState(ALL);
  const [status, setStatus] = useState<StatusFilter>("all");

  // ── Form thêm / sửa, hộp xác nhận ──
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [newPassword, setNewPassword] = useState<ResetResult | null>(null);
  const [pending, startTransition] = useTransition();
  const roles = assignableRoles(viewer);
  const isAdmin = viewer.role === "ADMIN";

  // Chạy thao tác khóa / mở khóa / đặt lại mật khẩu trên server
  function runConfirm(a: NonNullable<ConfirmAction>, opts: { sendEmail?: boolean } = {}) {
    startTransition(async () => {
      if (a.kind === "reset") {
        const r = await resetStaffPassword(a.staff.id, opts);
        setConfirm(null);
        if (r.ok && r.data) setNewPassword(r.data);
        else if (!r.ok) setNotice({ tone: "error", text: r.error });
        return;
      }
      const r = await setStaffActive(a.staff.id, a.kind === "unlock");
      setConfirm(null);
      setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
    });
  }

  const people = staff.filter((s) => !s.isSystemAdmin);
  const stats = [
    { key: ALL, label: "Tổng nhân viên", value: people.filter((s) => s.isActive).length, icon: Users, tone: "text-foreground" },
    { key: "MAIN_BARBER", label: "Thợ chính", value: countPos(people, "MAIN_BARBER"), icon: Scissors, tone: "text-amber-600" },
    { key: "ASSISTANT_BARBER", label: "Thợ phụ", value: countPos(people, "ASSISTANT_BARBER"), icon: Sparkles, tone: "text-sky-600" },
    { key: "SHAMPOO", label: "Thợ gội", value: countPos(people, "SHAMPOO"), icon: ShowerHead, tone: "text-teal-600" },
    { key: "locked", label: "Đã khóa", value: people.filter((s) => !s.isActive).length, icon: UserRoundX, tone: "text-red-600" },
  ];

  const filtered = useMemo(() => {
    const term = plainText(q);
    return staff.filter((s) => {
      if (term) {
        const hay = plainText(`${s.fullName} ${s.phone ?? ""} ${s.email ?? ""}`);
        if (!hay.includes(term) && !(s.phone ?? "").includes(q.replace(/\D/g, "") || "␀")) return false;
      }
      if (branch !== ALL && s.homeBranch?.id !== branch) return false;
      if (position !== ALL && s.position !== position) return false;
      if (role !== ALL && s.role !== role) return false;
      if (status === "active" && !s.isActive) return false;
      if (status === "locked" && s.isActive) return false;
      return true;
    });
  }, [staff, q, branch, position, role, status]);

  const { pageItems, paging } = usePagination(filtered, {
    storageKey: "staff",
    filterKey: [q, branch, position, role, status].join("|"),
    sizes: PAGE_SIZES,
  });

  const hasFilter = q || branch !== ALL || position !== ALL || role !== ALL || status !== "all";
  const clearFilters = () => {
    setQ("");
    setBranch(ALL);
    setPosition(ALL);
    setRole(ALL);
    setStatus("all");
  };

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (s: StaffRow) => {
    setEditing(s);
    setFormOpen(true);
  };

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 fit:h-[calc(100svh-3.5rem)] fit:gap-5">
      {/* ── Tiêu đề ── */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Nhân viên</h1>
          <p className="text-muted-foreground">
            {isAdmin ? "Quản lý thợ, thu ngân, quản lý ở tất cả chi nhánh." : `Nhân viên chi nhánh ${branches[0]?.name ?? "của bạn"}.`}
          </p>
        </div>
        <Button onClick={openAdd} className="h-10 gap-2 px-4 shadow-sm shadow-primary/30">
          <Plus className="size-4" /> Thêm nhân viên
        </Button>
      </div>

      {notice && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className={cn(
            "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
            notice.tone === "success" && "border-emerald-300 bg-emerald-50 text-emerald-900",
            notice.tone === "warning" && "border-amber-300 bg-amber-50 text-amber-900",
            notice.tone === "error" && "border-red-300 bg-red-50 text-red-900",
          )}
        >
          <span className="flex items-center gap-2">
            {notice.tone === "success" ? <CheckCircle2 className="size-4 shrink-0" /> : notice.tone === "warning" ? <AlertTriangle className="size-4 shrink-0" /> : <AlertCircle className="size-4 shrink-0" />}
            {notice.text}
          </span>
          <button onClick={() => setNotice(null)} aria-label="Đóng" className="text-muted-foreground hover:text-foreground">
            <X className="size-4" />
          </button>
        </motion.div>
      )}

      {/* ── Thẻ thống kê (bấm để lọc nhanh) ── */}
      <div className="grid shrink-0 grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5 fit:grid-cols-5 fit:max-lg:gap-2">
        {stats.map((s, i) => {
          const selected =
            (s.key === "locked" && status === "locked") ||
            (s.key !== ALL && s.key !== "locked" && position === s.key) ||
            (s.key === ALL && !hasFilter);
          return (
            <motion.button
              key={s.key}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: -2 }}
              onClick={() => {
                clearFilters();
                if (s.key === "locked") setStatus("locked");
                else if (s.key !== ALL) setPosition(s.key);
              }}
              className={cn(
                "group relative overflow-hidden rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-primary/50 fit:max-lg:p-3",
                selected && "border-primary ring-2 ring-primary/20",
                i === 0 && "col-span-2 lg:col-span-1 fit:col-span-1",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground fit:max-lg:text-xs">{s.label}</span>
                <s.icon className={cn("size-4 shrink-0 fit:max-lg:hidden", s.tone)} />
              </div>
              <div className="mt-2 text-3xl font-semibold tabular-nums">{s.value}</div>
              <span className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-primary transition-transform group-hover:scale-x-100" />
            </motion.button>
          );
        })}
      </div>

      {/* ── Thanh lọc ── */}
      <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0 fit:min-h-104 fit:flex-1">
        <div className="flex shrink-0 flex-col gap-3 border-b p-3 sm:p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên, số điện thoại, email…"
              className="h-9 pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
            <SimpleSelect
              value={branch}
              onValueChange={setBranch}
              className="h-9 lg:w-48"
              options={[{ value: ALL, label: "Tất cả chi nhánh" }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
            />
            <SimpleSelect
              value={position}
              onValueChange={setPosition}
              className="h-9 lg:w-40"
              options={[
                { value: ALL, label: "Mọi chức danh" },
                ...(Object.keys(POSITION_LABEL) as Position[]).map((p) => ({ value: p, label: POSITION_LABEL[p] })),
              ]}
            />
            <SimpleSelect
              value={role}
              onValueChange={setRole}
              className="col-span-2 h-9 sm:col-span-1 lg:w-40"
              options={[
                { value: ALL, label: "Mọi quyền" },
                ...(Object.keys(ROLE_LABEL) as Role[]).map((r) => ({ value: r, label: ROLE_LABEL[r] })),
              ]}
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <Tabs value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
            <TabsList>
              <TabsTrigger value="all">Tất cả</TabsTrigger>
              <TabsTrigger value="active">Đang làm</TabsTrigger>
              <TabsTrigger value="locked">Đã khóa</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <span>
              <b className="text-foreground tabular-nums">{filtered.length}</b> / {staff.length} người
            </span>
            {hasFilter && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-7 gap-1">
                <X className="size-3.5" /> Xóa lọc
              </Button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState onClear={clearFilters} onAdd={openAdd} filtered={!!hasFilter} />
        ) : (
          <>
            {/* Máy tính: dạng bảng */}
            {/* key theo trang: sang trang thì cuộn lại từ đầu */}
            <div key={`${paging.page}-${paging.size}`} className="hidden min-h-0 flex-1 flex-col md:flex">
              <Table containerClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
                <TableHeader className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)]">
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="pl-4">Nhân viên</TableHead>
                    <TableHead>Liên hệ</TableHead>
                    <TableHead>Chức danh</TableHead>
                    <TableHead>Quyền</TableHead>
                    <TableHead>Chi nhánh gốc</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Đăng nhập gần nhất</TableHead>
                    <TableHead className="w-12 pr-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageItems.map((s, i) => (
                    <TableRow
                      key={s.id}
                      className={cn("animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both", !s.isActive && "opacity-60")}
                      style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                    >
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-3">
                          <StaffAvatar name={s.fullName} position={s.position} isSystemAdmin={s.isSystemAdmin} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{s.fullName}</p>
                            {s.isSystemAdmin && <p className="text-xs text-muted-foreground">Tài khoản hệ thống</p>}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <ContactLines staff={s} />
                      </TableCell>
                      <TableCell>
                        <PositionBadge position={s.position} level={s.level} />
                      </TableCell>
                      <TableCell>
                        <RoleBadge role={s.role} isSystemAdmin={s.isSystemAdmin} />
                      </TableCell>
                      <TableCell className="min-w-36 text-sm whitespace-normal">
                        {s.homeBranch?.name ?? <span className="text-muted-foreground">Toàn chuỗi</span>}
                      </TableCell>
                      <TableCell>
                        <StatusBadge isActive={s.isActive} mustChangePassword={s.mustChangePassword} />
                      </TableCell>
                      <TableCell className="hidden text-sm text-muted-foreground 2xl:table-cell">
                        {s.lastLoginAt ? formatDateTime(s.lastLoginAt) : "Chưa đăng nhập"}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <RowActions staff={s} viewer={viewer} onEdit={openEdit} onConfirm={setConfirm} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Điện thoại: dạng thẻ */}
            <ul className="divide-y md:hidden">
              {pageItems.map((s) => (
                <li key={s.id} className={cn("flex items-start gap-3 p-3", !s.isActive && "opacity-60")}>
                  <StaffAvatar name={s.fullName} position={s.position} isSystemAdmin={s.isSystemAdmin} className="mt-0.5 size-10" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate font-medium">{s.fullName}</p>
                      <RowActions staff={s} viewer={viewer} onEdit={openEdit} onConfirm={setConfirm} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <PositionBadge position={s.position} level={s.level} />
                      <RoleBadge role={s.role} isSystemAdmin={s.isSystemAdmin} />
                    </div>
                    <ContactLines staff={s} />
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{s.homeBranch?.name ?? "Toàn chuỗi"}</span>
                      <StatusBadge isActive={s.isActive} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <PaginationBar {...paging} unit="người" />
          </>
        )}
      </Card>

      <StaffFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        staff={editing}
        branches={branches}
        roles={roles}
        onSaved={(msg, warning) => setNotice(warning ? { tone: "warning", text: `${msg} ${warning}` } : { tone: "success", text: msg })}
      />

      <ConfirmDialog key={confirm ? confirm.kind + confirm.staff.id : "none"} action={confirm} pending={pending} onClose={() => setConfirm(null)} onConfirm={runConfirm} />

      <NewPasswordDialog result={newPassword} onClose={() => setNewPassword(null)} />
    </div>
  );
}

// ───────────────────────── Thành phần nhỏ ─────────────────────────

function ContactLines({ staff }: { staff: StaffRow }) {
  return (
    <div className="space-y-0.5 text-sm">
      {staff.phone && (
        <a href={`tel:${staff.phone}`} className="flex items-center gap-1.5 hover:text-primary">
          <Phone className="size-3.5 text-muted-foreground" />
          <span className="tabular-nums">{formatPhone(staff.phone)}</span>
        </a>
      )}
      {staff.email && (
        <a href={`mailto:${staff.email}`} className="flex items-center gap-1.5 text-muted-foreground hover:text-primary">
          <Mail className="size-3.5" />
          <span className="max-w-52 truncate" title={staff.email}>{staff.email}</span>
        </a>
      )}
    </div>
  );
}

function RowActions({
  staff,
  viewer,
  onEdit,
  onConfirm,
}: {
  staff: StaffRow;
  viewer: Viewer;
  onEdit: (s: StaffRow) => void;
  onConfirm: (a: ConfirmAction) => void;
}) {
  const locked = !canManage(viewer, { ...staff, homeBranchId: staff.homeBranch?.id ?? null });
  const reason = staff.isSystemAdmin
    ? "Tài khoản hệ thống (sửa trong .env)"
    : staff.id === viewer.id
      ? "Đây là tài khoản của bạn"
      : "Không có quyền thao tác";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" className="size-8" aria-label={`Thao tác với ${staff.fullName}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        {locked ? (
          <DropdownMenuItem disabled>
            <Lock /> {reason}
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onClick={() => onEdit(staff)}>
              <Pencil /> Sửa thông tin
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onConfirm({ kind: "reset", staff })}>
              <KeyRound /> Đặt lại mật khẩu
            </DropdownMenuItem>
            {staff.isActive && (
              <DropdownMenuItem render={<Link href={`/shifts?q=${encodeURIComponent(staff.fullName)}`} />}>
                <CalendarRange /> {viewer.role === "ADMIN" ? "Xếp ca, điều động" : "Xếp ca"}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            {staff.isActive ? (
              <DropdownMenuItem variant="destructive" onClick={() => onConfirm({ kind: "lock", staff })}>
                <Lock /> Khóa tài khoản
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => onConfirm({ kind: "unlock", staff })}>
                <LockOpen /> Mở khóa tài khoản
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ConfirmDialog({
  action,
  pending,
  onClose,
  onConfirm,
}: {
  action: ConfirmAction;
  pending: boolean;
  onClose: () => void;
  onConfirm: (a: NonNullable<ConfirmAction>, opts?: { sendEmail?: boolean }) => void;
}) {
  const [sendEmail, setSendEmail] = useState(true);
  const resetEmail = action?.kind === "reset" ? action.staff.email : null;
  const copy = action
    ? {
        lock: {
          title: `Khóa tài khoản ${action.staff.fullName}?`,
          desc: "Người này sẽ bị đăng xuất và không đăng nhập được nữa. Lịch sử làm việc, hoa hồng vẫn được giữ nguyên. Có thể mở khóa lại bất cứ lúc nào.",
          cta: "Khóa tài khoản",
          destructive: true,
        },
        unlock: {
          title: `Mở khóa ${action.staff.fullName}?`,
          desc: "Người này sẽ đăng nhập lại được với mật khẩu hiện tại.",
          cta: "Mở khóa",
          destructive: false,
        },
        reset: {
          title: `Đặt lại mật khẩu cho ${action.staff.fullName}?`,
          desc: "Hệ thống sẽ tạo một mật khẩu tạm để anh/chị gửi cho nhân viên. Lần đăng nhập tới họ bắt buộc phải đổi mật khẩu mới.",
          cta: "Tạo mật khẩu tạm",
          destructive: false,
        },
      }[action.kind]
    : null;

  return (
    <Dialog open={!!action} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {copy && action && (
          <>
            <DialogHeader>
              <DialogTitle>{copy.title}</DialogTitle>
              <DialogDescription>{copy.desc}</DialogDescription>
            </DialogHeader>
            {resetEmail && (
              <label htmlFor="resetSendEmail" className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border p-3 hover:bg-muted/40">
                <span className="flex gap-2.5">
                  <Mail className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>
                    <span className="block text-sm font-medium">Gửi mật khẩu mới qua email</span>
                    <span className="block text-xs break-all text-muted-foreground">Tới {resetEmail}</span>
                  </span>
                </span>
                <Switch id="resetSendEmail" checked={sendEmail} onCheckedChange={(v) => setSendEmail(!!v)} className="mt-1" />
              </label>
            )}
            <DialogFooter>
              <DialogClose render={<Button variant="outline" disabled={pending}>Hủy</Button>} />
              <Button variant={copy.destructive ? "destructive" : "default"} disabled={pending} onClick={() => onConfirm(action, { sendEmail: !!resetEmail && sendEmail })}>
                {pending && <Loader2 className="size-4 animate-spin" />}
                {copy.cta}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Hiện mật khẩu tạm vừa tạo (chỉ hiện 1 lần, đóng là mất)
function NewPasswordDialog({ result, onClose }: { result: ResetResult | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog open={!!result} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {result && (
          <>
            <DialogHeader>
              <DialogTitle>Mật khẩu tạm mới của {result.fullName}</DialogTitle>
              <DialogDescription>
                {result.email?.ok ? "Có thể gửi thêm qua Zalo nếu cần." : "Gửi mật khẩu này cho nhân viên."} Mật khẩu chỉ hiện <b>một lần</b>. Lần đăng nhập tới họ phải đặt mật khẩu riêng. Các thiết bị đang đăng nhập bằng mật khẩu cũ đã bị đăng xuất.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-dashed border-primary/50 bg-primary/5 px-5 py-4">
              <span className="font-mono text-3xl font-semibold tracking-[0.35em]">{result.password}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(result.password);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
                {copied ? "Đã chép" : "Sao chép"}
              </Button>
            </div>
            {result.email && (
              <div
                className={cn(
                  "flex gap-2 rounded-lg border p-3 text-sm",
                  result.email.ok ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-amber-300 bg-amber-50 text-amber-900",
                )}
              >
                {result.email.ok ? <Mail className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
                <span className="break-all">
                  {result.email.ok
                    ? result.email.preview
                      ? <>Chế độ xem trước: email tới <b>{result.email.to}</b> đã được lưu ra thư mục .mail-preview (chưa gửi thật).</>
                      : <>Đã gửi mật khẩu mới tới <b>{result.email.to}</b>.</>
                    : <>Chưa gửi được email ({result.email.error}). Hãy gửi mật khẩu qua Zalo.</>}
                </span>
              </div>
            )}
            <DialogFooter>
              <DialogClose render={<Button>Xong</Button>} />
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EmptyState({ filtered, onClear, onAdd }: { filtered: boolean; onClear: () => void; onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Users className="size-7" />
      </div>
      <p className="font-medium">{filtered ? "Không có nhân viên nào khớp bộ lọc" : "Chưa có nhân viên nào"}</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        {filtered ? "Thử đổi từ khóa hoặc bỏ bớt điều kiện lọc." : "Thêm thợ, thu ngân, quản lý để bắt đầu xếp ca và tính hoa hồng."}
      </p>
      {filtered ? (
        <Button variant="outline" onClick={onClear}>
          Xóa bộ lọc
        </Button>
      ) : (
        <Button onClick={onAdd}>
          <Plus className="size-4" /> Thêm nhân viên
        </Button>
      )}
    </div>
  );
}

// ───────────────────────── Tiện ích ─────────────────────────

function countPos(list: StaffRow[], p: Position) {
  return list.filter((s) => s.isActive && s.position === p).length;
}
