import type { BillStatus, OvertimeStatus, PaymentMethod, Position, ServiceCategory } from "@/generated/prisma/enums";
import type { LevelExtra } from "@/lib/catalog";

export type PosService = {
  id: string;
  name: string;
  category: ServiceCategory;
  price: number; // giá tại chi nhánh đang chọn
  isPriceFrom: boolean;
  durationMinutes: number;
  commissions: { position: Position; ratePercent: number }[];
  levelExtras: LevelExtra[];
};
export type PosProduct = { id: string; name: string; price: number; stock: number };

/** Khách đang làm, chờ thanh toán */
export type ServingTicket = { id: string; number: number; name: string | null; phone: string | null; staffId: string | null; staffName: string; asked: boolean; startTime: string };

export type CustomerHint = { name: string; note: string | null; visits: number; lastVisit: string | null; lastWork: string | null };

export type BillRow = {
  id: string;
  code: string;
  branchName: string;
  status: BillStatus;
  startedAt: string;
  createdAt: string;
  createdBy: string;
  customer: { name: string; phone: string | null } | null;
  subtotal: number;
  discount: number;
  discountReason: string | null;
  total: number;
  paymentMethod: PaymentMethod;
  transferRef: string | null;
  tip: number;
  tipName: string | null;
  tipPaid: boolean;
  note: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  canCancel: boolean;
  /** Được báo phiếu sai để Quản lý hủy */
  canAsk: boolean;
  /** Lần báo sai gần nhất; refused = null là đang chờ */
  ask: { by: string; reason: string; refused: string | null } | null;
  overtime: OvertimeStatus | null;
  overtimeNote: string | null;
  /** Hoa hồng của chính người xem ở phiếu này; null = không có phần */
  mine: number | null;
  lines: {
    id: string;
    name: string;
    quantity: number;
    unitPrice: number;
    levelExtra: number;
    amount: number;
    /** commission = null: người xem không được biết hoa hồng của người này */
    staff: { name: string; rate: number | null; commission: number | null }[];
  }[];
};
