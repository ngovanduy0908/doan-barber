// Luật phân quyền quản lý nhân viên (dùng chung cho server và giao diện)
import type { Role } from "@/generated/prisma/enums";

type Actor = { id: string; role: Role; homeBranchId: string | null };
type Target = { id: string; role: Role; homeBranchId: string | null; isSystemAdmin: boolean };

/** Ai được vào trang Nhân viên */
export const STAFF_MANAGER_ROLES: Role[] = ["ADMIN", "MANAGER"];

/** Quyền mà người này được phép gán cho người khác */
export function assignableRoles(actor: Pick<Actor, "role">): Exclude<Role, "ADMIN">[] {
  if (actor.role === "ADMIN") return ["STAFF", "CASHIER", "MANAGER"];
  if (actor.role === "MANAGER") return ["STAFF", "CASHIER"];
  return [];
}

/** Có được tạo / sửa người thuộc chi nhánh này không */
export function canUseBranch(actor: Actor, branchId: string): boolean {
  if (actor.role === "ADMIN") return true;
  return actor.role === "MANAGER" && actor.homeBranchId === branchId;
}

/** Có được sửa / khóa / đặt lại mật khẩu cho người này không */
export function canManage(actor: Actor, target: Target): boolean {
  if (target.isSystemAdmin) return false; // admin hệ thống chỉ sửa qua .env
  if (actor.id === target.id) return false; // không tự khóa / tự hạ quyền mình
  if (actor.role === "ADMIN") return true;
  if (actor.role === "MANAGER") {
    return target.homeBranchId === actor.homeBranchId && (target.role === "STAFF" || target.role === "CASHIER");
  }
  return false;
}

/** Ai được vào trang Ca làm (Quản lý chỉ xếp người của chi nhánh mình, xem canManage) */
export const SHIFT_VIEW_ROLES: Role[] = ["ADMIN", "MANAGER"];

/** Chỉ Admin được điều động giữa các chi nhánh và sửa quy định giờ làm, ngày nghỉ */
export function canTransferStaff(actor: Pick<Actor, "role">): boolean {
  return actor.role === "ADMIN";
}

/** Ai được vào trang Chi nhánh (Quản lý chỉ xem chi nhánh của mình) */
export const BRANCH_VIEW_ROLES: Role[] = ["ADMIN", "MANAGER"];

/** Chỉ Admin được thêm / sửa / đóng / xóa chi nhánh */
export function canEditBranches(actor: Pick<Actor, "role">): boolean {
  return actor.role === "ADMIN";
}

/** Ai được vào trang Dịch vụ, Sản phẩm (Quản lý chỉ xem giá và nhập kho chi nhánh mình) */
export const CATALOG_VIEW_ROLES: Role[] = ["ADMIN", "MANAGER"];

/** Chỉ Admin được thêm / sửa dịch vụ, sản phẩm, giá và hoa hồng */
export function canEditCatalog(actor: Pick<Actor, "role">): boolean {
  return actor.role === "ADMIN";
}

/** Giảm giá, hủy phiếu: chỉ Quản lý (chi nhánh mình, xem canUseBranch) và Admin */
export function canAdjustBills(actor: Pick<Actor, "role">): boolean {
  return actor.role === "ADMIN" || actor.role === "MANAGER";
}

/** Ai được vào trang duyệt phiếu ngoài giờ */
export const OVERTIME_ROLES: Role[] = ["ADMIN", "MANAGER"];

/** Phiếu ngoài giờ người này được duyệt: Quản lý chỉ chi nhánh mình, trừ phiếu mình lên hoặc có làm (Admin duyệt) */
export const overtimeScope = (actor: Pick<Actor, "id" | "role" | "homeBranchId">) =>
  actor.role === "ADMIN"
    ? {}
    : {
        branchId: actor.role === "MANAGER" && actor.homeBranchId ? actor.homeBranchId : "__none__",
        createdById: { not: actor.id },
        lines: { none: { staff: { some: { userId: actor.id } } } },
      };

/** Ai được đếm tiền chốt ca. Thợ tự lên phiếu thì không tự chốt */
export const CLOSE_ROLES: Role[] = ["ADMIN", "MANAGER", "CASHIER"];

/** Ai được xem báo cáo (Quản lý chỉ xem chi nhánh mình) */
export const REPORT_VIEW_ROLES: Role[] = ["ADMIN", "MANAGER"];

/** Cảnh báo về tiền (hủy phiếu, giảm giá, lệch quầy): chỉ Admin, vì Quản lý là người bị xem lại */
export const REVIEW_ROLES: Role[] = ["ADMIN"];

/** Ai được xem danh sách khách hàng */
export const CUSTOMER_VIEW_ROLES: Role[] = ["ADMIN", "MANAGER", "CASHIER"];

/** Đơn xin nghỉ người này được duyệt, khớp với canManage: Quản lý duyệt thợ, thu ngân chi nhánh mình; đơn của Quản lý do Admin duyệt */
export const decidable = (actor: Pick<Actor, "id" | "role" | "homeBranchId">) =>
  actor.role === "ADMIN" ? { id: { not: actor.id } } : { homeBranchId: actor.role === "MANAGER" && actor.homeBranchId ? actor.homeBranchId : "__none__", role: { in: ["STAFF", "CASHIER"] as Role[] } };
