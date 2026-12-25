import "server-only";
import { prisma } from "@/lib/prisma";
import { DEFAULT_RULES, type WorkRules } from "@/lib/schedule";

/** Quy định giờ làm, ngày nghỉ đang áp dụng cho cả chuỗi */
export async function getWorkRules(): Promise<WorkRules> {
  const row = await prisma.workRule.findUnique({ where: { id: 1 } });
  if (!row) return DEFAULT_RULES;
  const { workStart, workEnd, monthlyOffDays, annualLeaveDays, maxOffInRow, noticeDays, maxOffPerBranch, avoidWeekend, lateGrace } = row;
  return { workStart, workEnd, monthlyOffDays, annualLeaveDays, maxOffInRow, noticeDays, maxOffPerBranch, avoidWeekend, lateGrace };
}
