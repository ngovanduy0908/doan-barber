import type { DayOffType, LeaveStatus } from "@/generated/prisma/enums";

export type LeaveRow = {
  id: string;
  name: string;
  branch: string | null;
  type: DayOffType;
  from: string;
  to: string;
  days: number;
  reason: string | null;
  status: LeaveStatus;
  reply: string | null;
  decidedBy: string | null;
  /** "24/12/2026 14:05" */
  sentAt: string;
};
/** Loại nghỉ xin được. "Không báo" chỉ Quản lý ghi */
export const REQUEST_TYPES = ["MONTHLY", "ANNUAL", "UNPAID"] as const satisfies DayOffType[];
export type RequestType = (typeof REQUEST_TYPES)[number];
export const LEAVE_STATUS: Record<LeaveStatus, { label: string; badge: string }> = {
  PENDING: { label: "Chờ duyệt", badge: "bg-amber-100 text-amber-900" },
  APPROVED: { label: "Đã duyệt", badge: "bg-emerald-100 text-emerald-900" },
  REJECTED: { label: "Không duyệt", badge: "bg-red-100 text-red-900" },
  CANCELLED: { label: "Đã rút", badge: "bg-stone-200 text-stone-800" },
};
