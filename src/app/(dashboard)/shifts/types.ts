import type { Position } from "@/generated/prisma/enums";
import type { DayPlan } from "@/lib/schedule";
import type { ActionResult } from "@/lib/validation";

export type StaffWeek = {
  id: string;
  name: string;
  position: Position | null;
  level: number | null;
  homeBranchId: string;
  editable: boolean;
  /** Ngày đầu tiên có trong hệ thống, không xếp lịch trước ngày này */
  since: string;
  monthlyUsed: number;
  annualUsed: number;
  days: DayPlan[]; // thứ 2 -> chủ nhật
  late: boolean[];
};

export type BranchInfo = { id: string; name: string; isActive: boolean };

/** warnings: chưa lưu, cần người dùng xem lại rồi bấm "Vẫn lưu" */
export type SaveDayResult = ActionResult | { ok: false; error: null; warnings: string[] };
