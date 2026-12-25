import type { Position } from "@/generated/prisma/enums";

export type ClockRow = {
  id: string;
  name: string;
  position: Position | null;
  branchId: string;
  branch: string;
  start: string;
  end: string;
  inAt: string | null;
  outAt: string | null;
  inMeters: number | null;
  outMeters: number | null;
  lateMinutes: number;
  earlyMinutes: number;
  /** Có dòng đi muộn trong bảng lương */
  late: boolean;
  edited: string | null;
  canEdit: boolean;
  status: "WAITING" | "MISSING" | "WORKING" | "NO_OUT" | "DONE";
};
export const CLOCK_STATUS: Record<ClockRow["status"], { label: string; badge: string }> = {
  WAITING: { label: "Chưa tới giờ", badge: "bg-stone-200 text-stone-800" },
  MISSING: { label: "Chưa vào ca", badge: "bg-red-100 text-red-900" },
  WORKING: { label: "Đang làm", badge: "bg-emerald-100 text-emerald-900" },
  NO_OUT: { label: "Quên ra ca", badge: "bg-amber-100 text-amber-900" },
  DONE: { label: "Đã ra ca", badge: "bg-stone-200 text-stone-800" },
};
