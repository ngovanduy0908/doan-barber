// Cách tính lương một người trong một tháng. Không đụng tới database để dễ kiểm tra
import type { PayEntryType, Position } from "@/generated/prisma/enums";
import { dayMonth, diffDays, monthBounds } from "@/lib/dates";
import { vnd } from "@/lib/format";

export const ENTRY_LABEL: Record<PayEntryType, string> = { BONUS: "Thưởng thêm", ADVANCE: "Ứng lương", PENALTY: "Phạt, trừ", LATE: "Đi muộn" };

export type Entry = { id: string; type: PayEntryType; date: string; amount: number; note: string | null };
type Work = { amount: number; bills: number };

export type SlipInput = {
  userId: string;
  name: string;
  position: Position | null;
  branch: string | null;
  isActive: boolean;
  month: string;
  baseSalary: number | null;
  startDate: string | null;
  endDate: string | null;
  allowedOff: number;
  off: { MONTHLY: number; ANNUAL: number; UNPAID: number; ABSENT: number };
  services: Work;
  afterHours: Work;
  sales: Work;
  attendanceBonus: number;
  entries: Entry[];
};

export type Slip = SlipInput & {
  monthDays: number;
  employedDays: number;
  /** Lương cứng theo số ngày còn làm ở tiệm trong tháng */
  base: number;
  unpaidDays: number;
  unpaidCut: number;
  commission: number;
  attendance: number;
  /** Vì sao không có thưởng chuyên cần; null = được thưởng, hoặc chi nhánh không đặt mức thưởng */
  attendanceLost: string | null;
  bonus: number;
  penalty: number;
  advance: number;
  net: number;
};

export function computeSlip(i: SlipInput): Slip {
  const { from, to } = monthBounds(i.month);
  const monthDays = diffDays(from, to) + 1;
  const first = i.startDate && i.startDate > from ? i.startDate : from;
  const last = i.endDate && i.endDate < to ? i.endDate : to;
  const employedDays = Math.max(0, diffDays(first, last) + 1);
  const salary = i.baseSalary ?? 0;
  const base = Math.round((salary * employedDays) / monthDays);

  // Nghỉ tháng quá số ngày được phép thì phần dư tính như nghỉ không lương
  const unpaidDays = i.off.UNPAID + i.off.ABSENT + Math.max(0, i.off.MONTHLY - i.allowedOff);
  const perDay = salary / Math.max(1, monthDays - i.allowedOff);
  const unpaidCut = Math.min(base, Math.round(perDay * unpaidDays));

  const sum = (type: PayEntryType) => i.entries.reduce((n, e) => n + (e.type === type ? e.amount : 0), 0);
  const late = i.entries.filter((e) => e.type === "LATE").length;
  const attendanceLost = !i.attendanceBonus
    ? null
    : employedDays < monthDays || !i.isActive
      ? "không làm đủ cả tháng"
      : unpaidDays
        ? `nghỉ không lương ${unpaidDays} ngày`
        : late
          ? `đi muộn ${late} lần`
          : null;
  const attendance = attendanceLost ? 0 : i.attendanceBonus;

  const commission = i.services.amount + i.afterHours.amount + i.sales.amount;
  const [bonus, penalty, advance] = [sum("BONUS"), sum("PENALTY"), sum("ADVANCE")];
  return { ...i, monthDays, employedDays, base, unpaidDays, unpaidCut, commission, attendance, attendanceLost, bonus, penalty, advance, net: base - unpaidCut + commission + attendance + bonus - penalty - advance };
}

export type SlipLine = { key: string; label: string; detail: string | null; amount: number };

/** Các dòng của phiếu lương, cộng lại đúng bằng thực nhận */
export function slipLines(s: Slip): SlipLine[] {
  const bills = (w: Work) => `${w.bills} phiếu`;
  const lines: (SlipLine | false)[] = [
    { key: "base", label: "Lương cứng", detail: s.employedDays < s.monthDays ? `Làm ${s.employedDays}/${s.monthDays} ngày của tháng, mức ${vnd.format(s.baseSalary ?? 0)}` : null, amount: s.base },
    s.unpaidDays > 0 && { key: "unpaid", label: "Trừ nghỉ không lương", detail: `${s.unpaidDays} ngày, chia theo ${s.monthDays - s.allowedOff} ngày công`, amount: -s.unpaidCut },
    { key: "services", label: "Hoa hồng dịch vụ", detail: bills(s.services), amount: s.services.amount },
    s.afterHours.bills > 0 && { key: "after", label: "Hoa hồng ngoài giờ", detail: bills(s.afterHours), amount: s.afterHours.amount },
    s.sales.bills > 0 && { key: "sales", label: "Hoa hồng bán hàng", detail: bills(s.sales), amount: s.sales.amount },
    s.attendanceBonus > 0 && { key: "attendance", label: "Thưởng chuyên cần", detail: s.attendanceLost && `Không được thưởng: ${s.attendanceLost}`, amount: s.attendance },
    ...s.entries
      .filter((e) => e.type !== "LATE")
      .map((e) => ({ key: e.id, label: ENTRY_LABEL[e.type], detail: [dayMonth(e.date), e.note].filter(Boolean).join(", "), amount: e.type === "BONUS" ? e.amount : -e.amount })),
  ];
  return lines.filter((l): l is SlipLine => !!l);
}

export const isMonth = (m: unknown): m is string => typeof m === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
export const monthLabel = (m: string) => `Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}`;
/** Cộng trừ tháng */
export function shiftMonth(m: string, n: number) {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
