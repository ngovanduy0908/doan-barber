import type { Position } from "@/generated/prisma/enums";
import type { LatLng } from "@/lib/geo";

export type BranchRow = {
  id: string;
  name: string;
  address: string | null; // số nhà, tên đường
  provinceCode: number | null;
  wardCode: number | null;
  fullAddress: string | null; // ghép cả xã/phường, tỉnh
  location: LatLng | null; // vị trí chấm trên bản đồ
  checkInRadius: number; // mét, bán kính chấm công
  managerPhones: { name: string; phone: string }[]; // hotline, ưu tiên hơn số chủ chuỗi
  openTime: string;
  closeTime: string;
  isActive: boolean;
  createdAt: string;
  activeStaff: number; // nhân viên đang làm có chi nhánh gốc ở đây
  byPosition: Partial<Record<Position, number>>;
  managers: string[]; // tên quản lý chi nhánh
  hasData: boolean; // đã có nhân viên / ca / hàng trong kho / khách -> không xóa được, chỉ tạm đóng
};
