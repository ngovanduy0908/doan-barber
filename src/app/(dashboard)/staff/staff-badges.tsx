// Nhãn màu dùng chung cho trang nhân viên
import { ShieldCheck } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { POSITION_LABEL, ROLE_LABEL } from "@/lib/labels";
import type { Position, Role } from "@/generated/prisma/enums";

// Mỗi chức danh một màu để nhìn bảng là phân biệt được ngay
export const POSITION_STYLE: Record<Position, { badge: string; avatar: string; dot: string }> = {
  MAIN_BARBER: {
    badge: "bg-amber-100 text-amber-900 ring-amber-300/60",
    avatar: "bg-amber-500 text-white",
    dot: "bg-amber-500",
  },
  ASSISTANT_BARBER: {
    badge: "bg-sky-100 text-sky-900 ring-sky-300/60",
    avatar: "bg-sky-600 text-white",
    dot: "bg-sky-600",
  },
  SHAMPOO: {
    badge: "bg-teal-100 text-teal-900 ring-teal-300/60",
    avatar: "bg-teal-600 text-white",
    dot: "bg-teal-600",
  },
  RECEPTIONIST: {
    badge: "bg-violet-100 text-violet-900 ring-violet-300/60",
    avatar: "bg-violet-600 text-white",
    dot: "bg-violet-600",
  },
};

export function StaffAvatar({ name, position, isSystemAdmin, className }: { name: string; position: Position | null; isSystemAdmin?: boolean; className?: string }) {
  const color = isSystemAdmin ? "bg-stone-900 text-amber-300" : position ? POSITION_STYLE[position].avatar : "bg-stone-400 text-white";
  return (
    <Avatar className={cn("size-9", className)}>
      <AvatarFallback className={cn("text-xs font-semibold", color)}>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

export function PositionBadge({ position, level }: { position: Position | null; level?: number | null }) {
  if (!position) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", POSITION_STYLE[position].badge)}>
      <span className={cn("size-1.5 rounded-full", POSITION_STYLE[position].dot)} />
      {POSITION_LABEL[position]}
      {level ? <span className="opacity-60">· Bậc {level}</span> : null}
    </span>
  );
}

const ROLE_STYLE: Record<Role, string> = {
  ADMIN: "bg-stone-900 text-amber-300",
  MANAGER: "bg-primary/15 text-amber-900",
  CASHIER: "bg-emerald-100 text-emerald-900",
  STAFF: "bg-muted text-muted-foreground",
};

export function RoleBadge({ role, isSystemAdmin }: { role: Role; isSystemAdmin?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium", ROLE_STYLE[role])}>
      {isSystemAdmin && <ShieldCheck className="size-3.5" />}
      {ROLE_LABEL[role]}
    </span>
  );
}

export function StatusBadge({ isActive, mustChangePassword }: { isActive: boolean; mustChangePassword?: boolean }) {
  if (!isActive)
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
        <span className="size-2 rounded-full bg-red-500" /> Đã khóa
      </span>
    );
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
        </span>
        Đang làm việc
      </span>
      {mustChangePassword && <span className="text-[11px] text-amber-700">Chờ đổi mật khẩu</span>}
    </span>
  );
}
