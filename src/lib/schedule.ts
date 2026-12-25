// Luật tính lịch: mặc định ai cũng làm cả ngày ở chi nhánh gốc, chỉ lưu ngày khác thường
import type { DayOffType } from "@/generated/prisma/enums";

export type WorkRules = {
  workStart: string;
  workEnd: string;
  monthlyOffDays: number;
  annualLeaveDays: number;
  maxOffInRow: number;
  noticeDays: number;
  maxOffPerBranch: number;
  avoidWeekend: boolean;
  lateGrace: number;
};

// Trùng với @default trong schema.prisma
export const DEFAULT_RULES: WorkRules = {
  workStart: "08:10",
  workEnd: "20:00",
  monthlyOffDays: 4,
  annualLeaveDays: 12,
  maxOffInRow: 2,
  noticeDays: 3,
  maxOffPerBranch: 2,
  avoidWeekend: true,
  lateGrace: 10,
};

export type DayPlan =
  | { kind: "NONE" } // chưa vào làm, hoặc ngày này không thuộc phạm vi người xem
  | { kind: "WORK"; branchId: string; start: string; end: string; note: string | null }
  | { kind: "OFF"; type: DayOffType; note: string | null };

export function dayPlan(
  homeBranchId: string,
  rules: Pick<WorkRules, "workStart" | "workEnd">,
  off: { type: DayOffType; note: string | null } | undefined,
  shift: { branchId: string; start: string; end: string; note: string | null } | undefined,
): DayPlan {
  if (off) return { kind: "OFF", type: off.type, note: off.note };
  if (shift) return { kind: "WORK", branchId: shift.branchId, start: shift.start, end: shift.end, note: shift.note };
  return { kind: "WORK", branchId: homeBranchId, start: rules.workStart, end: rules.workEnd, note: null };
}

export const DAY_OFF: Record<DayOffType, { label: string; short: string; hint: string; badge: string }> = {
  MONTHLY: { label: "Nghỉ tháng", short: "Nghỉ", hint: "Tính vào số ngày được nghỉ mỗi tháng", badge: "bg-stone-200 text-stone-800" },
  ANNUAL: { label: "Phép năm", short: "Phép năm", hint: "Vẫn hưởng lương, dành cho người đã làm đủ 12 tháng", badge: "bg-emerald-100 text-emerald-900" },
  UNPAID: { label: "Nghỉ thêm không lương", short: "Không lương", hint: "Ốm, việc riêng, khi đã hết ngày nghỉ tháng", badge: "bg-orange-100 text-orange-900" },
  ABSENT: { label: "Nghỉ không báo", short: "Không báo", hint: "Tự ý nghỉ mà không báo trước", badge: "bg-red-100 text-red-900" },
};

/** "Đoàn Barber - 181 Trần Cung" -> "181 Trần Cung" */
export const shortBranch = (name: string) => name.replace(/^Đoàn Barber\s*-\s*/, "");
