import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession, type SessionPayload } from "@/lib/session-token";
import type { Role } from "@/generated/prisma/enums";

export async function createSession(payload: SessionPayload) {
  const token = await signSession(payload);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // JavaScript trên trình duyệt không đọc được -> chống đánh cắp
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

const userSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  position: true,
  isSystemAdmin: true,
  isActive: true,
  mustChangePassword: true,
  sessionVersion: true,
  homeBranchId: true,
  homeBranch: { select: { id: true, name: true } },
} as const;

/**
 * Lấy người đang đăng nhập.
 * - Chưa đăng nhập / phiên bị thu hồi / tài khoản bị khóa -> về /login
 * - Đang phải đổi mật khẩu tạm -> về /change-password (trừ khi allowMustChange)
 */
export async function getCurrentUser(opts: { allowMustChange?: boolean } = {}) {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: userSelect });
  // Vé hợp lệ nhưng tài khoản không còn / bị khóa / phiên cũ -> xóa vé rồi mới về /login
  if (!user || !user.isActive || user.sessionVersion !== session.ver) redirect("/logout");
  if (user.mustChangePassword && !opts.allowMustChange) redirect("/change-password");
  return user;
}

export type CurrentUser = Awaited<ReturnType<typeof getCurrentUser>>;

/** Chỉ cho các quyền được liệt kê; còn lại về trang tổng quan */
export async function requireRole(roles: Role[]) {
  const user = await getCurrentUser();
  if (!roles.includes(user.role)) redirect("/?denied=1");
  return user;
}
