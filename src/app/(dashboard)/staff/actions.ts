"use server";

// Xử lý phía server cho trang Nhân viên: thêm, sửa, khóa / mở khóa, đặt lại mật khẩu.
// Mọi thao tác đều kiểm tra lại quyền ở đây (không tin giao diện).
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { isEmail, normalizePhone } from "@/lib/phone";
import { assignableRoles, canManage, canUseBranch, STAFF_MANAGER_ROLES } from "@/lib/permissions";
import { POSITION_LABEL, ROLE_LABEL } from "@/lib/labels";
import { sendMail } from "@/lib/mail";
import { tempPasswordEmail } from "@/lib/mail/templates";

export type FieldErrors = Partial<Record<"fullName" | "phone" | "email" | "contact" | "branchId" | "password" | "role", string>>;
export type ActionResult<T = undefined> =
  | { ok: true; message: string; data?: T; warning?: string }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

const POSITIONS = ["MAIN_BARBER", "ASSISTANT_BARBER", "SHAMPOO", "RECEPTIONIST"] as const;
const BARBER_POSITIONS = ["MAIN_BARBER", "ASSISTANT_BARBER"];

const baseSchema = z.object({
  fullName: z.string().trim().min(2, "Nhập họ tên (ít nhất 2 ký tự)").max(80, "Họ tên quá dài"),
  phone: z.string().trim().optional().default(""),
  email: z.string().trim().optional().default(""),
  role: z.enum(["STAFF", "CASHIER", "MANAGER"], { message: "Quyền không hợp lệ" }),
  position: z.enum(POSITIONS).nullable(),
  level: z.number().int().min(1).max(5).nullable(),
  homeBranchId: z.string().min(1, "Chọn chi nhánh gốc"),
});

const createSchema = baseSchema.extend({
  tempPassword: z.string().regex(/^\d{6}$/, "Mật khẩu tạm gồm đúng 6 chữ số"),
  mustChangePassword: z.boolean(),
  sendEmail: z.boolean().optional().default(false), // gửi mật khẩu tạm vào email nhân viên
});

const updateSchema = baseSchema.extend({
  id: z.string().min(1),
  isActive: z.boolean(),
});

export type CreateStaffInput = z.input<typeof createSchema>;
export type UpdateStaffInput = z.input<typeof updateSchema>;

// ───────────────────────── Thêm nhân viên ─────────────────────────

export async function createStaff(input: CreateStaffInput): Promise<ActionResult> {
  const actor = await getActor();
  if (!actor) return { ok: false, error: "Bạn không có quyền thêm nhân viên." };

  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;

  const contact = normalizeContact(d.phone, d.email);
  if (!contact.ok) return contact.result;

  const perm = checkAssign(actor, d.role, d.homeBranchId);
  if (perm) return perm;
  if (!(await branchExists(d.homeBranchId))) return { ok: false, error: "Chi nhánh không tồn tại.", fieldErrors: { branchId: "Chi nhánh không tồn tại" } };

  const dup = await findDuplicate(contact.phone, contact.email);
  if (dup) return dup;

  let created;
  try {
    created = await prisma.user.create({
      include: { homeBranch: { select: { name: true } } },
      data: {
        fullName: d.fullName,
        phone: contact.phone,
        email: contact.email,
        role: d.role,
        position: d.position,
        level: d.position && BARBER_POSITIONS.includes(d.position) ? d.level : null,
        homeBranchId: d.homeBranchId,
        passwordHash: await hashPassword(d.tempPassword),
        mustChangePassword: d.mustChangePassword,
      },
    });
  } catch (e) {
    return dbFail(e);
  }

  revalidatePath("/", "layout");

  if (d.sendEmail && created.email) {
    const mail = await emailPassword(created, d.tempPassword, "welcome");
    if (mail.ok) return { ok: true, message: `Đã thêm ${d.fullName} và ${mail.preview ? "tạo bản xem trước email (chưa gửi thật)" : `gửi mật khẩu tạm tới ${created.email}`}.` };
    return {
      ok: true,
      message: `Đã thêm ${d.fullName}.`,
      warning: `Chưa gửi được email (${mail.error}). Hãy gửi mật khẩu tạm ${d.tempPassword} cho nhân viên qua Zalo.`,
    };
  }
  return { ok: true, message: `Đã thêm ${d.fullName}. Nhớ gửi mật khẩu tạm cho nhân viên.` };
}

// ───────────────────────── Sửa nhân viên ─────────────────────────

export async function updateStaff(input: UpdateStaffInput): Promise<ActionResult> {
  const actor = await getActor();
  if (!actor) return { ok: false, error: "Bạn không có quyền sửa nhân viên." };

  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const d = parsed.data;

  const target = await prisma.user.findUnique({ where: { id: d.id } });
  if (!target) return { ok: false, error: "Không tìm thấy nhân viên." };
  if (!canManage(actor, target)) return { ok: false, error: "Bạn không có quyền sửa người này." };

  const contact = normalizeContact(d.phone, d.email);
  if (!contact.ok) return contact.result;

  const perm = checkAssign(actor, d.role, d.homeBranchId);
  if (perm) return perm;
  if (!(await branchExists(d.homeBranchId))) return { ok: false, error: "Chi nhánh không tồn tại.", fieldErrors: { branchId: "Chi nhánh không tồn tại" } };

  const dup = await findDuplicate(contact.phone, contact.email, d.id);
  if (dup) return dup;

  try {
    await prisma.user.update({
      where: { id: d.id },
      data: {
        fullName: d.fullName,
        phone: contact.phone,
        email: contact.email,
        role: d.role,
        position: d.position,
        level: d.position && BARBER_POSITIONS.includes(d.position) ? d.level : null,
        homeBranchId: d.homeBranchId,
        isActive: d.isActive,
        // Khóa tài khoản thì đăng xuất mọi thiết bị
        ...(target.isActive && !d.isActive ? { sessionVersion: { increment: 1 } } : {}),
      },
    });
  } catch (e) {
    return dbFail(e);
  }

  revalidatePath("/", "layout");
  return { ok: true, message: `Đã lưu thông tin ${d.fullName}.` };
}

// ───────────────────────── Khóa / mở khóa ─────────────────────────

export async function setStaffActive(id: string, active: boolean): Promise<ActionResult> {
  const actor = await getActor();
  if (!actor) return { ok: false, error: "Bạn không có quyền thực hiện." };

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { ok: false, error: "Không tìm thấy nhân viên." };
  if (!canManage(actor, target)) return { ok: false, error: "Bạn không có quyền khóa / mở khóa người này." };

  await prisma.user.update({
    where: { id },
    data: active
      ? { isActive: true, failedLoginCount: 0, loginLockedUntil: null }
      : { isActive: false, sessionVersion: { increment: 1 } },
  });

  revalidatePath("/", "layout");
  return { ok: true, message: active ? `Đã mở khóa ${target.fullName}.` : `Đã khóa ${target.fullName}. Người này đã bị đăng xuất khỏi mọi thiết bị.` };
}

// ───────────────────────── Đặt lại mật khẩu ─────────────────────────

export type ResetResult = { password: string; fullName: string; email?: { to: string; ok: boolean; preview?: boolean; error?: string } };

export async function resetStaffPassword(id: string, opts: { sendEmail?: boolean } = {}): Promise<ActionResult<ResetResult>> {
  const actor = await getActor();
  if (!actor) return { ok: false, error: "Bạn không có quyền thực hiện." };

  const target = await prisma.user.findUnique({ where: { id }, include: { homeBranch: { select: { name: true } } } });
  if (!target) return { ok: false, error: "Không tìm thấy nhân viên." };
  if (!canManage(actor, target)) return { ok: false, error: "Bạn không có quyền đặt lại mật khẩu người này." };

  const password = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.user.update({
    where: { id },
    data: {
      passwordHash: await hashPassword(password),
      mustChangePassword: true, // mật khẩu do quản lý cấp -> luôn bắt đổi
      failedLoginCount: 0,
      loginLockedUntil: null,
      sessionVersion: { increment: 1 }, // đăng xuất các thiết bị đang dùng mật khẩu cũ
    },
  });

  revalidatePath("/", "layout");

  const data: ResetResult = { password, fullName: target.fullName };
  if (opts.sendEmail && target.email) {
    const mail = await emailPassword({ ...target, mustChangePassword: true }, password, "reset");
    data.email = mail.ok ? { to: target.email, ok: true, preview: mail.preview } : { to: target.email, ok: false, error: mail.error };
  }
  return { ok: true, message: `Đã đặt lại mật khẩu cho ${target.fullName}.`, data };
}

// ───────────────────────── Gửi email mật khẩu ─────────────────────────

type MailTarget = {
  fullName: string;
  email: string | null;
  phone: string | null;
  role: keyof typeof ROLE_LABEL;
  position: keyof typeof POSITION_LABEL | null;
  mustChangePassword: boolean;
  homeBranch: { name: string } | null;
};

async function emailPassword(u: MailTarget, password: string, kind: "welcome" | "reset") {
  if (!u.email) return { ok: false as const, error: "nhân viên chưa có email" };
  const r = await sendMail(
    tempPasswordEmail({
      to: u.email,
      fullName: u.fullName,
      password,
      loginIds: [u.phone, u.email].filter((x): x is string => !!x),
      branchName: u.homeBranch?.name,
      jobTitle: u.position ? POSITION_LABEL[u.position] : ROLE_LABEL[u.role],
      mustChangePassword: u.mustChangePassword,
      kind,
    }),
  );
  return r.ok ? { ok: true as const, preview: r.mode === "preview" } : { ok: false as const, error: r.error };
}

// ───────────────────────── Tiện ích ─────────────────────────

async function getActor() {
  const user = await getCurrentUser();
  return STAFF_MANAGER_ROLES.includes(user.role) ? user : null;
}

function checkAssign(actor: { role: "ADMIN" | "MANAGER" | "CASHIER" | "STAFF"; id: string; homeBranchId: string | null }, role: string, branchId: string): ActionResult | null {
  if (!assignableRoles(actor).includes(role as never)) {
    return { ok: false, error: "Bạn không được gán quyền này.", fieldErrors: { role: "Không được gán quyền này" } };
  }
  if (!canUseBranch(actor, branchId)) {
    return { ok: false, error: "Bạn chỉ được quản lý nhân viên ở chi nhánh của mình.", fieldErrors: { branchId: "Không thuộc chi nhánh của bạn" } };
  }
  return null;
}

function normalizeContact(rawPhone: string, rawEmail: string):
  | { ok: true; phone: string | null; email: string | null }
  | { ok: false; result: ActionResult } {
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  const email = rawEmail ? rawEmail.toLowerCase() : null;
  const fieldErrors: FieldErrors = {};
  if (!rawPhone && !rawEmail) fieldErrors.contact = "Cần ít nhất số điện thoại hoặc email để đăng nhập";
  if (rawPhone && !phone) fieldErrors.phone = "Số điện thoại không hợp lệ (vd 0901 234 567)";
  if (rawEmail && !isEmail(rawEmail)) fieldErrors.email = "Email không hợp lệ";
  if (Object.keys(fieldErrors).length) return { ok: false, result: { ok: false, error: "Kiểm tra lại thông tin liên hệ.", fieldErrors } };
  return { ok: true, phone, email };
}

async function findDuplicate(phone: string | null, email: string | null, excludeId?: string): Promise<ActionResult | null> {
  const or = [...(phone ? [{ phone }] : []), ...(email ? [{ email }] : [])];
  if (!or.length) return null;
  const other = await prisma.user.findFirst({
    where: { OR: or, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { fullName: true, phone: true, email: true },
  });
  if (!other) return null;
  const fieldErrors: FieldErrors = {};
  if (phone && other.phone === phone) fieldErrors.phone = `Số này đã dùng cho ${other.fullName}`;
  if (email && other.email === email) fieldErrors.email = `Email này đã dùng cho ${other.fullName}`;
  return { ok: false, error: "Số điện thoại hoặc email đã được dùng.", fieldErrors };
}

async function branchExists(id: string) {
  return !!(await prisma.branch.findFirst({ where: { id, isActive: true }, select: { id: true } }));
}

function zodFail(error: z.ZodError): ActionResult {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    const map: Record<string, keyof FieldErrors> = { fullName: "fullName", homeBranchId: "branchId", tempPassword: "password", role: "role" };
    if (typeof key === "string" && map[key] && !fieldErrors[map[key]]) fieldErrors[map[key]] = issue.message;
  }
  return { ok: false, error: "Kiểm tra lại các ô được đánh dấu đỏ.", fieldErrors };
}

function dbFail(e: unknown): ActionResult {
  const code = (e as { code?: string })?.code;
  if (code === "P2002") return { ok: false, error: "Số điện thoại hoặc email đã được dùng." };
  console.error(e);
  return { ok: false, error: "Có lỗi khi lưu. Thử lại sau." };
}
