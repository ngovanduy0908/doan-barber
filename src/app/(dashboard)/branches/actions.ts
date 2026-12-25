"use server";

// Xử lý phía server cho trang Chi nhánh: thêm, sửa, tạm đóng / mở lại, xóa.
// Chỉ Admin được thay đổi; mọi thao tác đều kiểm tra lại quyền ở đây.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { canEditBranches } from "@/lib/permissions";
import { findDivision } from "@/lib/divisions";
import { inVietnam } from "@/lib/geo";

export type BranchFieldErrors = Partial<Record<"name" | "address" | "provinceCode" | "wardCode" | "location" | "checkInRadius" | "openTime" | "closeTime", string>>;
export type BranchActionResult = { ok: true; message: string } | { ok: false; error: string; fieldErrors?: BranchFieldErrors };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const branchSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên chi nhánh (ít nhất 2 ký tự)").max(80, "Tên quá dài"),
  address: z.string().trim().max(200, "Địa chỉ quá dài").optional().default(""),
  provinceCode: z.number().int().nullable(),
  wardCode: z.number().int().nullable(),
  location: z.object({ lat: z.number(), lng: z.number() }).refine(inVietnam, "Vị trí nằm ngoài Việt Nam").nullable(),
  checkInRadius: z.number({ error: "Nhập số mét" }).int().min(30, "Ít nhất 30 m").max(500, "Tối đa 500 m"),
  openTime: z.string().regex(TIME, "Giờ không hợp lệ"),
  closeTime: z.string().regex(TIME, "Giờ không hợp lệ"),
});

export type BranchInput = z.input<typeof branchSchema>;

// ───────────────────────── Thêm / sửa ─────────────────────────

export async function createBranch(input: BranchInput): Promise<BranchActionResult> {
  if (!(await isAdmin())) return { ok: false, error: "Chỉ Admin được thêm chi nhánh." };
  const v = await validate(input);
  if (!v.ok) return v.result;

  await prisma.branch.create({ data: v.data });
  revalidatePath("/", "layout");
  return { ok: true, message: `Đã mở chi nhánh ${v.data.name}.` };
}

export async function updateBranch(id: string, input: BranchInput): Promise<BranchActionResult> {
  if (!(await isAdmin())) return { ok: false, error: "Chỉ Admin được sửa chi nhánh." };
  const branch = await prisma.branch.findUnique({ where: { id }, select: { id: true } });
  if (!branch) return { ok: false, error: "Không tìm thấy chi nhánh." };
  const v = await validate(input, id);
  if (!v.ok) return v.result;

  await prisma.branch.update({ where: { id }, data: v.data });
  revalidatePath("/", "layout");
  return { ok: true, message: `Đã lưu thông tin ${v.data.name}.` };
}

// ───────────────────────── Tạm đóng / mở lại ─────────────────────────

export async function setBranchActive(id: string, active: boolean): Promise<BranchActionResult> {
  if (!(await isAdmin())) return { ok: false, error: "Chỉ Admin được đóng / mở chi nhánh." };
  const branch = await prisma.branch.findUnique({ where: { id }, select: { name: true, isActive: true } });
  if (!branch) return { ok: false, error: "Không tìm thấy chi nhánh." };

  if (!active) {
    const [staffCount, activeBranches] = await Promise.all([
      prisma.user.count({ where: { homeBranchId: id, isActive: true } }),
      prisma.branch.count({ where: { isActive: true } }),
    ]);
    if (staffCount > 0) {
      return {
        ok: false,
        error: `${branch.name} còn ${staffCount} nhân viên đang làm. Chuyển họ sang chi nhánh khác (hoặc khóa tài khoản) trước khi tạm đóng.`,
      };
    }
    if (branch.isActive && activeBranches <= 1) return { ok: false, error: "Phải còn ít nhất 1 chi nhánh đang hoạt động." };
  }

  await prisma.branch.update({ where: { id }, data: { isActive: active } });
  revalidatePath("/", "layout");
  return { ok: true, message: active ? `Đã mở lại ${branch.name}.` : `Đã tạm đóng ${branch.name}. Dữ liệu cũ vẫn được giữ.` };
}

// ───────────────────────── Xóa (chỉ khi chưa có dữ liệu) ─────────────────────────

export async function deleteBranch(id: string): Promise<BranchActionResult> {
  if (!(await isAdmin())) return { ok: false, error: "Chỉ Admin được xóa chi nhánh." };
  const branch = await prisma.branch.findUnique({
    where: { id },
    select: { name: true, isActive: true, _count: { select: { homeStaff: true, shifts: true, stockMovements: true, customers: true, bills: true, cashCloses: true, queueTickets: true, appointments: true, attendances: true } } },
  });
  if (!branch) return { ok: false, error: "Không tìm thấy chi nhánh." };

  const c = branch._count;
  if (c.homeStaff + c.shifts + c.stockMovements + c.customers + c.bills + c.cashCloses + c.queueTickets + c.appointments + c.attendances > 0) {
    return { ok: false, error: `${branch.name} đã có dữ liệu (nhân viên, ca làm, hàng trong kho hoặc khách) nên không xóa được. Hãy dùng “Tạm đóng” thay thế.` };
  }
  if (branch.isActive && (await prisma.branch.count({ where: { isActive: true } })) <= 1) {
    return { ok: false, error: "Phải còn ít nhất 1 chi nhánh đang hoạt động." };
  }

  await prisma.branch.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: true, message: `Đã xóa ${branch.name}.` };
}

// ───────────────────────── Tiện ích ─────────────────────────

async function isAdmin() {
  return canEditBranches(await getCurrentUser());
}

type BranchData = {
  name: string;
  address: string | null;
  provinceCode: number | null;
  wardCode: number | null;
  latitude: number | null;
  longitude: number | null;
  checkInRadius: number;
  openTime: string;
  closeTime: string;
};

async function validate(
  input: BranchInput,
  excludeId?: string,
): Promise<{ ok: true; data: BranchData } | { ok: false; result: BranchActionResult }> {
  const parsed = branchSchema.safeParse(input);
  const fieldErrors: BranchFieldErrors = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof BranchFieldErrors;
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, result: { ok: false, error: "Kiểm tra lại các ô được đánh dấu đỏ.", fieldErrors } };
  }
  const d = parsed.data;

  const { province, ward } = findDivision(d.provinceCode, d.wardCode);
  if (d.provinceCode !== null && !province) fieldErrors.provinceCode = "Tỉnh thành không hợp lệ";
  else if (province && !ward) fieldErrors.wardCode = "Chọn xã / phường";
  if (d.closeTime <= d.openTime) fieldErrors.closeTime = "Giờ đóng cửa phải sau giờ mở cửa";

  const same = await prisma.branch.findFirst({
    where: { name: { equals: d.name, mode: "insensitive" }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (same) fieldErrors.name = "Đã có chi nhánh trùng tên này";

  if (Object.keys(fieldErrors).length) return { ok: false, result: { ok: false, error: "Kiểm tra lại các ô được đánh dấu đỏ.", fieldErrors } };
  return {
    ok: true,
    data: {
      name: d.name,
      address: d.address || null,
      provinceCode: province?.code ?? null,
      wardCode: ward?.code ?? null,
      latitude: d.location?.lat ?? null,
      longitude: d.location?.lng ?? null,
      checkInRadius: d.checkInRadius,
      openTime: d.openTime,
      closeTime: d.closeTime,
    },
  };
}
