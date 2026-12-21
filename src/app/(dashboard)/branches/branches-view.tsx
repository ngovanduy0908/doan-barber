"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Power,
  PowerOff,
  Search,
  Store,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePagination } from "@/hooks/use-pagination";
import { plainText } from "@/lib/text";
import { cn } from "@/lib/utils";
import { formatPhone } from "@/lib/format";
import { googleEmbedUrl, googleMapsUrl } from "@/lib/geo";
import { POSITION_LABEL } from "@/lib/labels";
import type { Position } from "@/generated/prisma/enums";
import { POSITION_STYLE } from "../staff/staff-badges";
import { deleteBranch, setBranchActive } from "./actions";
import { BranchFormSheet } from "./branch-form-sheet";
import type { BranchRow } from "./types";

type ConfirmAction = { kind: "close" | "reopen" | "delete"; branch: BranchRow } | null;
type StatusFilter = "all" | "active" | "closed";
type Notice = { tone: "success" | "error"; text: string } | null;

const PAGE_SIZES = [5, 10, 20, 50];
const POSITIONS: Position[] = ["MAIN_BARBER", "ASSISTANT_BARBER", "SHAMPOO", "RECEPTIONIST"];

export function BranchesView({ branches, ownerPhone, canEdit }: { branches: BranchRow[]; ownerPhone: string | null; canEdit: boolean }) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, startTransition] = useTransition();
  const now = useVietnamMinutes();

  // ── Bộ lọc ──
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const filtered = useMemo(() => {
    const term = plainText(q);
    return branches.filter((b) => {
      if (status !== "all" && b.isActive !== (status === "active")) return false;
      return !term || plainText([b.name, b.fullAddress, ...b.managers].join(" ")).includes(term);
    });
  }, [branches, q, status]);
  const { pageItems, paging } = usePagination(filtered, { storageKey: "branches", filterKey: `${q}|${status}`, sizes: PAGE_SIZES });

  const active = branches.filter((b) => b.isActive);
  const stats = [
    { label: "Đang hoạt động", value: active.length, icon: Store, tone: "text-emerald-600" },
    { label: "Nhân viên toàn chuỗi", value: active.reduce((n, b) => n + b.activeStaff, 0), icon: Users, tone: "text-amber-600" },
    { label: "Tạm đóng", value: branches.length - active.length, icon: PowerOff, tone: "text-stone-500" },
  ];

  function runConfirm(a: NonNullable<ConfirmAction>) {
    startTransition(async () => {
      const r = a.kind === "delete" ? await deleteBranch(a.branch.id) : await setBranchActive(a.branch.id, a.kind === "reopen");
      setConfirm(null);
      setNotice(r.ok ? { tone: "success", text: r.message } : { tone: "error", text: r.error });
    });
  }

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 fit:h-[calc(100svh-3.5rem)] fit:gap-5">
      {/* ── Tiêu đề ── */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Chi nhánh</h1>
          <p className="text-muted-foreground">{canEdit ? "Quản lý các cửa hàng trong chuỗi Đoàn Barber." : "Thông tin chi nhánh của bạn."}</p>
        </div>
        {canEdit && (
          <Button onClick={openAdd} className="h-10 gap-2 px-4 shadow-sm shadow-primary/30">
            <Plus className="size-4" /> Thêm chi nhánh
          </Button>
        )}
      </div>

      {notice && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className={cn(
            "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
            notice.tone === "success" ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-red-300 bg-red-50 text-red-900",
          )}
        >
          <span className="flex items-start gap-2">
            {notice.tone === "success" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
            {notice.text}
          </span>
          <button onClick={() => setNotice(null)} aria-label="Đóng" className="text-muted-foreground hover:text-foreground">
            <X className="size-4" />
          </button>
        </motion.div>
      )}

      {/* ── Thống kê ── */}
      {canEdit && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {stats.map((s) => (
            <Card key={s.label} className="flex-row items-center justify-between gap-2 px-4 py-4">
              <div>
                <p className="text-sm text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">{s.value}</p>
              </div>
              <s.icon className={cn("size-6", s.tone)} />
            </Card>
          ))}
        </div>
      )}

      {/* ── Danh sách chi nhánh ── */}
      {branches.length === 0 ? (
        <Card className="items-center gap-3 px-6 py-16 text-center">
          <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Store className="size-7" />
          </div>
          <p className="font-medium">Chưa có chi nhánh nào</p>
          {canEdit && (
            <Button onClick={openAdd}>
              <Plus className="size-4" /> Thêm chi nhánh
            </Button>
          )}
        </Card>
      ) : (
        <Card data-paged-list className="scroll-mt-16 gap-0 overflow-hidden p-0 fit:min-h-104 fit:flex-1">
          {/* Quản lý chỉ có một chi nhánh nên không cần lọc, phân trang */}
          {canEdit && (
            <div className="flex shrink-0 flex-col gap-3 border-b p-3 sm:flex-row sm:items-center sm:p-4">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên, địa chỉ, quản lý…" aria-label="Tìm chi nhánh" className="h-9 pl-9" />
              </div>
              <Tabs value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
                <TabsList>
                  <TabsTrigger value="all">Tất cả</TabsTrigger>
                  <TabsTrigger value="active">Hoạt động</TabsTrigger>
                  <TabsTrigger value="closed">Tạm đóng</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          )}
          <div key={`${paging.page}-${paging.size}`} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/20 [scrollbar-width:thin] p-3 sm:p-4">
            {pageItems.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <p className="font-medium">Không có chi nhánh nào khớp bộ lọc</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setQ("");
                    setStatus("all");
                  }}
                >
                  Xóa bộ lọc
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {pageItems.map((b, i) => (
                  <motion.div key={b.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                    <BranchCard
                      branch={b}
                      ownerPhone={ownerPhone}
                      now={now}
                      canEdit={canEdit}
                      onEdit={() => {
                        setEditing(b);
                        setFormOpen(true);
                      }}
                      onConfirm={setConfirm}
                    />
                  </motion.div>
                ))}
              </div>
            )}
          </div>
          {canEdit && <PaginationBar {...paging} unit="chi nhánh" />}
        </Card>
      )}

      {canEdit && (
        <BranchFormSheet
          open={formOpen}
          onOpenChange={setFormOpen}
          branch={editing}
          ownerPhone={ownerPhone}
          onSaved={(msg) => setNotice({ tone: "success", text: msg })}
        />
      )}
      <ConfirmDialog key={confirm ? confirm.kind + confirm.branch.id : "none"} action={confirm} pending={pending} onClose={() => setConfirm(null)} onConfirm={runConfirm} />
    </div>
  );
}

// ───────────────────────── Thẻ chi nhánh ─────────────────────────

function BranchCard({
  branch: b,
  ownerPhone,
  now,
  canEdit,
  onEdit,
  onConfirm,
}: {
  branch: BranchRow;
  ownerPhone: string | null;
  now: number | null;
  canEdit: boolean;
  onEdit: () => void;
  onConfirm: (a: ConfirmAction) => void;
}) {
  const openNow = now !== null && b.isActive ? isOpenAt(now, b.openTime, b.closeTime) : null;
  const mapUrl = b.location ? googleMapsUrl(`${b.location.lat},${b.location.lng}`) : b.fullAddress ? googleMapsUrl(b.fullAddress) : null;
  // Hotline là số quản lý chi nhánh; số chủ chuỗi hiện sau
  const phones = [
    ...b.managerPhones.map((m) => ({ phone: m.phone, label: "Hotline" })),
    ...(ownerPhone && !b.managerPhones.some((m) => m.phone === ownerPhone) ? [{ phone: ownerPhone, label: "Chủ chuỗi" }] : []),
  ];

  return (
    <Card className={cn("h-full gap-0 overflow-hidden p-0 transition hover:shadow-md", !b.isActive && "opacity-70")}>
      {/* Đầu thẻ */}
      <div className={cn("relative px-5 pt-5 pb-4", b.isActive ? "bg-gradient-to-br from-stone-900 to-stone-800 text-stone-50" : "bg-muted")}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className={cn("grid size-10 shrink-0 place-items-center rounded-xl", b.isActive ? "bg-primary text-stone-900" : "bg-stone-300 text-stone-600")}>
              <Store className="size-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-semibold">{b.name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                {b.isActive ? (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-medium text-emerald-300">Đang hoạt động</span>
                ) : (
                  <span className="rounded-full bg-stone-300 px-2 py-0.5 font-medium text-stone-700">Tạm đóng</span>
                )}
                {openNow !== null && (
                  <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium", openNow ? "bg-primary/20 text-primary" : "bg-white/10 text-stone-300")}>
                    <span className={cn("size-1.5 rounded-full", openNow ? "animate-pulse bg-primary" : "bg-stone-400")} />
                    {openNow ? "Đang mở cửa" : "Ngoài giờ"}
                  </span>
                )}
              </div>
            </div>
          </div>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" size="icon" className={cn("size-8 shrink-0", b.isActive && "text-stone-300 hover:bg-white/10 hover:text-white")} aria-label={`Thao tác với ${b.name}`}>
                    <MoreHorizontal className="size-4" />
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil /> Sửa thông tin
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {b.isActive ? (
                  <DropdownMenuItem onClick={() => onConfirm({ kind: "close", branch: b })}>
                    <PowerOff /> Tạm đóng chi nhánh
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => onConfirm({ kind: "reopen", branch: b })}>
                    <Power /> Mở lại chi nhánh
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem variant="destructive" disabled={b.hasData} onClick={() => onConfirm({ kind: "delete", branch: b })}>
                  <Trash2 /> {b.hasData ? "Xóa (đã có dữ liệu)" : "Xóa chi nhánh"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* Thông tin */}
      <div className="flex flex-1 flex-col gap-3 px-5 py-4 text-sm">
        <InfoLine icon={MapPin}>
          {b.fullAddress ? (
            <a href={mapUrl!} target="_blank" rel="noreferrer" className="hover:text-primary hover:underline">
              {b.fullAddress}
            </a>
          ) : (
            <span className="text-muted-foreground italic">Chưa có địa chỉ</span>
          )}
        </InfoLine>
        <InfoLine icon={Phone}>
          {phones.length ? (
            phones.map((p) => (
              <div key={p.phone} className="flex flex-wrap items-baseline gap-x-2">
                <a href={`tel:${p.phone}`} className={cn("tabular-nums hover:text-primary", p === phones[0] && "font-medium")}>
                  {formatPhone(p.phone)}
                </a>
                <span className="text-xs text-muted-foreground">{p.label}</span>
              </div>
            ))
          ) : (
            <span className="text-muted-foreground italic">Chưa có số điện thoại</span>
          )}
        </InfoLine>
        <InfoLine icon={Clock}>
          <span className="tabular-nums">
            {b.openTime} – {b.closeTime}
          </span>
          <span className="text-muted-foreground"> · hằng ngày</span>
        </InfoLine>
        <InfoLine icon={Crown}>
          {b.managers.length ? <span>Quản lý: <b className="font-medium">{b.managers.join(", ")}</b></span> : <span className="text-muted-foreground italic">Chưa có quản lý</span>}
        </InfoLine>

        {/* Vị trí cửa hàng */}
        {b.location ? (
          <div className="overflow-hidden rounded-lg border">
            <iframe src={googleEmbedUrl(b.location)} title={`Bản đồ ${b.name}`} loading="lazy" className="block h-40 w-full border-0 bg-muted" />
            <a href={mapUrl!} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 border-t py-2 text-xs font-medium hover:bg-muted">
              <ExternalLink className="size-3.5" /> Mở trong Google Maps
            </a>
          </div>
        ) : (
          canEdit && (
            <button type="button" onClick={onEdit} className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed py-3 text-xs text-muted-foreground hover:border-primary hover:text-primary">
              <MapPin className="size-3.5" /> Chấm vị trí cửa hàng trên bản đồ
            </button>
          )
        )}

        {/* Thành phần nhân sự */}
        <div className="mt-auto rounded-lg border bg-muted/30 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Nhân sự</span>
            <span className="text-sm font-semibold tabular-nums">{b.activeStaff} người</span>
          </div>
          {b.activeStaff > 0 ? (
            <>
              <div className="flex h-2 overflow-hidden rounded-full bg-muted">
                {POSITIONS.map((p) =>
                  b.byPosition[p] ? <div key={p} className={POSITION_STYLE[p].dot} style={{ width: `${(b.byPosition[p]! / b.activeStaff) * 100}%` }} title={`${POSITION_LABEL[p]}: ${b.byPosition[p]}`} /> : null,
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {POSITIONS.filter((p) => b.byPosition[p]).map((p) => (
                  <span key={p} className="inline-flex items-center gap-1">
                    <span className={cn("size-2 rounded-full", POSITION_STYLE[p].dot)} />
                    {POSITION_LABEL[p]} <b className="text-foreground tabular-nums">{b.byPosition[p]}</b>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Chưa có nhân viên.</p>
          )}
        </div>

        <Link href={`/staff?branch=${b.id}`} className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline">
          <Users className="size-4" /> Xem nhân viên chi nhánh
        </Link>
      </div>
    </Card>
  );
}

function InfoLine({ icon: Icon, children }: { icon: typeof MapPin; children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

// ───────────────────────── Hộp xác nhận ─────────────────────────

function ConfirmDialog({
  action,
  pending,
  onClose,
  onConfirm,
}: {
  action: ConfirmAction;
  pending: boolean;
  onClose: () => void;
  onConfirm: (a: NonNullable<ConfirmAction>) => void;
}) {
  const copy = action
    ? {
        close: {
          title: `Tạm đóng ${action.branch.name}?`,
          desc:
            action.branch.activeStaff > 0
              ? `Chi nhánh còn ${action.branch.activeStaff} nhân viên đang làm. Hãy chuyển họ sang chi nhánh khác trước (trang Nhân viên → Sửa → Chi nhánh gốc).`
              : "Chi nhánh sẽ không hiện khi thêm nhân viên, xếp ca. Toàn bộ dữ liệu cũ vẫn được giữ, có thể mở lại bất cứ lúc nào.",
          cta: "Tạm đóng",
          destructive: true,
          blocked: action.branch.activeStaff > 0,
        },
        reopen: { title: `Mở lại ${action.branch.name}?`, desc: "Chi nhánh sẽ hoạt động trở lại.", cta: "Mở lại", destructive: false },
        delete: {
          title: `Xóa hẳn ${action.branch.name}?`,
          desc: "Chi nhánh chưa có dữ liệu nào nên có thể xóa. Thao tác này không hoàn tác được.",
          cta: "Xóa chi nhánh",
          destructive: true,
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
            <DialogFooter>
              <DialogClose render={<Button variant="outline" disabled={pending}>{"blocked" in copy && copy.blocked ? "Đã hiểu" : "Hủy"}</Button>} />
              <Button variant={copy.destructive ? "destructive" : "default"} disabled={pending || ("blocked" in copy && copy.blocked)} onClick={() => onConfirm(action)}>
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

// ───────────────────────── Giờ Việt Nam ─────────────────────────

// Số phút trong ngày theo giờ Việt Nam, cập nhật mỗi phút (null khi render trên server)
function useVietnamMinutes(): number | null {
  return useSyncExternalStore(
    (cb) => {
      const t = setInterval(cb, 60_000);
      return () => clearInterval(t);
    },
    () => {
      const parts = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" }).formatToParts(new Date());
      const h = Number(parts.find((p) => p.type === "hour")?.value);
      const m = Number(parts.find((p) => p.type === "minute")?.value);
      return h * 60 + m;
    },
    () => null,
  );
}

function isOpenAt(minutes: number, open: string, close: string) {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return minutes >= toMin(open) && minutes < toMin(close);
}
