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
