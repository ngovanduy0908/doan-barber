// Cách tính tiền của phiếu. Màn hình và server dùng CHUNG các hàm này để không bao giờ lệch nhau
import type { OvertimeStatus, PaymentMethod, Position, ServiceCategory } from "@/generated/prisma/enums";
import { levelExtra, type LevelExtra } from "@/lib/catalog";

export const PAYMENT_LABEL: Record<PaymentMethod, string> = { CASH: "Tiền mặt", TRANSFER: "Chuyển khoản" };
export const OVERTIME_LABEL: Record<OvertimeStatus, string> = { PENDING: "Chờ duyệt", APPROVED: "Đã duyệt", REJECTED: "Không duyệt" };
export const OVERTIME_BADGE: Record<OvertimeStatus, string> = { PENDING: "bg-amber-100 text-amber-900", APPROVED: "bg-emerald-100 text-emerald-900", REJECTED: "bg-stone-200 text-stone-800" };

type Commission = { position: Position; ratePercent: number };
type Worker = { position: Position | null; level: number | null };

export const rateOf = (commissions: Commission[], position: Position | null) => commissions.find((c) => c.position === position)?.ratePercent ?? 0;

/** Chức danh này có làm chính dịch vụ được không. Dịch vụ chưa đặt hoa hồng thì ai cũng chọn được */
export const canPerform = (commissions: Commission[], position: Position | null) => commissions.length === 0 || commissions.some((c) => c.position === position);

/** Uốn, nhuộm, combo: thợ chính làm, thêm một thợ phụ hưởng phần riêng */
export const canHaveHelper = (category: ServiceCategory, commissions: Commission[], main: Position | null) =>
  (category === "CHEMICAL" || category === "COMBO") && main !== "ASSISTANT_BARBER" && rateOf(commissions, "ASSISTANT_BARBER") > 0;

/** Cộng thêm theo bậc: chỉ khi khách yêu cầu đích danh một thợ chính bậc cao */
export const extraFor = (extras: LevelExtra[], worker: Worker | undefined, asked: boolean) =>
  asked && worker?.position === "MAIN_BARBER" ? levelExtra(extras, worker.level) : 0;

/** Chia tiền giảm giá cho từng dòng theo tỉ lệ, cộng lại luôn đúng bằng số giảm */
export function splitDiscount(amounts: number[], discount: number): number[] {
  const subtotal = amounts.reduce((a, b) => a + b, 0);
  if (!subtotal) return amounts.map(() => 0);
  let before = 0;
  let given = 0;
  return amounts.map((a) => {
    before += a;
    const upTo = Math.round((discount * before) / subtotal);
    const part = upTo - given;
    given = upTo;
    return part;
  });
}

export const commissionOf = (amount: number, ratePercent: number) => Math.round((amount * ratePercent) / 100);

/**
 * Khách bắt đầu làm ngoài giờ: cả nhóm thợ hưởng `percent`% dịch vụ. Thợ phụ giữ mức thường, phần còn lại về thợ chính.
 * Mức thường đang cao hơn thì giữ nguyên. Phần tử đầu là thợ chính.
 */
export const afterHoursRates = (rates: number[], percent: number) => {
  const helpers = rates.slice(1).reduce((a, b) => a + b, 0);
  return [Math.max(rates[0], percent - helpers), ...rates.slice(1)];
};

/** "2026-12-23", 7 -> "261223-007" */
export const billCode = (businessDate: string, number: number) => `${businessDate.slice(2).replaceAll("-", "")}-${String(number).padStart(3, "0")}`;

/** Nội dung chuyển khoản: ngắn, không dấu, dò được với sao kê */
export const transferRefOf = (clientKey: string) => `DOANBARBER ${clientKey.replaceAll("-", "").slice(0, 8).toUpperCase()}`;

/** Các lần đếm trước lần chốt mà bị lệch, theo thứ tự (âm là thiếu). Lần cuối là lần đã chốt nên không tính */
export const earlierGaps = (counts: { counted: number; expected: number }[]) => counts.slice(0, -1).map((c) => c.counted - c.expected).filter((d) => d !== 0);
