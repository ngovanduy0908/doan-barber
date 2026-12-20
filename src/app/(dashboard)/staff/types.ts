import type { Position, Role } from "@/generated/prisma/enums";

// Dữ liệu 1 nhân viên gửi xuống giao diện (chỉ các trường cần hiển thị, không có mật khẩu)
export type StaffRow = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: Role;
  position: Position | null;
  level: number | null;
  isActive: boolean;
  isSystemAdmin: boolean;
  mustChangePassword: boolean;
  homeBranch: { id: string; name: string } | null;
  lastLoginAt: string | null;
  createdAt: string;
};

export type BranchOption = { id: string; name: string };

// Người đang xem trang (để giao diện ẩn các nút không có quyền)
export type Viewer = { id: string; role: Role; homeBranchId: string | null };
