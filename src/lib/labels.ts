// Tên tiếng Việt cho các danh mục trong database
import type { Position, Role, ShiftType } from "@/generated/prisma/enums";

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Quản trị (Admin)",
  MANAGER: "Quản lý",
  CASHIER: "Thu ngân",
  STAFF: "Nhân viên",
};

export const POSITION_LABEL: Record<Position, string> = {
  MAIN_BARBER: "Thợ chính",
  ASSISTANT_BARBER: "Thợ phụ",
  SHAMPOO: "Thợ gội",
  RECEPTIONIST: "Lễ tân",
};

export const SHIFT_TYPE_LABEL: Record<ShiftType, string> = {
  REGULAR: "Ca thường",
  TRANSFER: "Điều động",
};
