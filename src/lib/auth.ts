import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession, type SessionPayload } from "@/lib/session-token";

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

// Lấy người đang đăng nhập; chưa đăng nhập (hoặc tài khoản bị khóa) thì chuyển về /login
export async function getCurrentUser() {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      position: true,
      isSystemAdmin: true,
      isActive: true,
      mustChangePassword: true,
      homeBranch: { select: { id: true, name: true } },
    },
  });
  // Vé hợp lệ nhưng tài khoản không còn / bị khóa -> xóa vé rồi mới về /login
  if (!user || !user.isActive) redirect("/logout");
  return user;
}
