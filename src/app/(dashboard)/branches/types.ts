import type { Position } from "@/generated/prisma/enums";

export type BranchRow = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  openTime: string;
  closeTime: string;
  isActive: boolean;
  createdAt: string;
  activeStaff: number; // nhân viên đang làm có chi nhánh gốc ở đây
  byPosition: Partial<Record<Position, number>>;
  managers: string[]; // tên quản lý chi nhánh
  hasData: boolean; // đã có nhân viên / ca / dịch vụ / khách -> không xóa được, chỉ tạm đóng
};
