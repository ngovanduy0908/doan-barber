"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { isEmail, normalizePhone } from "@/lib/phone";
import { createSession, deleteSession } from "@/lib/auth";

export type LoginState = { error?: string; identifier?: string; at?: number } | undefined;

const schema = z.object({
  identifier: z.string().trim().min(1, "Vui lòng nhập email hoặc số điện thoại"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

// Thông báo chung, không tiết lộ là sai email/sđt hay sai mật khẩu
const WRONG = "Email/số điện thoại hoặc mật khẩu không đúng";

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  });
  const identifier = String(formData.get("identifier") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message, identifier, at: Date.now() };

  const { identifier: id, password } = parsed.data;

  // Nhận diện người dùng nhập email hay số điện thoại
  let where: { email: string } | { phone: string };
  if (isEmail(id)) {
    where = { email: id.toLowerCase() };
  } else {
    const phone = normalizePhone(id);
    if (!phone) return { error: "Email hoặc số điện thoại không hợp lệ", identifier, at: Date.now() };
    where = { phone };
  }

  const user = await prisma.user.findUnique({ where });

  // Đang bị khóa tạm vì nhập sai nhiều lần
  const now = new Date();
  if (user?.loginLockedUntil && user.loginLockedUntil > now) {
    return { error: lockedMessage(user.loginLockedUntil, now), identifier, at: Date.now() };
  }

  const ok = user?.passwordHash ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !ok) {
    if (user) {
      // Đếm số lần sai; đủ MAX_FAILS thì khóa LOCK_MINUTES phút
      const fails = user.failedLoginCount + 1;
      const lock = fails >= MAX_FAILS;
      const until = new Date(now.getTime() + LOCK_MINUTES * 60_000);
      await prisma.user.update({
        where: { id: user.id },
        data: lock ? { failedLoginCount: 0, loginLockedUntil: until } : { failedLoginCount: fails },
      });
      if (lock) return { error: lockedMessage(until, now), identifier, at: Date.now() };
      const left = MAX_FAILS - fails;
      if (left <= 2) return { error: `${WRONG}. Còn ${left} lần thử trước khi bị khóa ${LOCK_MINUTES} phút.`, identifier, at: Date.now() };
    }
    return { error: WRONG, identifier, at: Date.now() };
  }
  if (!user.isActive) return { error: "Tài khoản đã bị khóa. Liên hệ quản lý.", identifier, at: Date.now() };

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: now, failedLoginCount: 0, loginLockedUntil: null },
  });
  await createSession({ userId: user.id, role: user.role, ver: user.sessionVersion });
  redirect(user.mustChangePassword ? "/change-password" : "/");
}

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

function lockedMessage(until: Date, now: Date) {
  const mins = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000));
  return `Nhập sai quá nhiều lần. Tài khoản tạm khóa, thử lại sau ${mins} phút hoặc nhờ quản lý đặt lại mật khẩu.`;
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
