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
  const ok = user?.passwordHash ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !ok) return { error: WRONG, identifier, at: Date.now() };
  if (!user.isActive) return { error: "Tài khoản đã bị khóa. Liên hệ quản lý.", identifier, at: Date.now() };

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession({ userId: user.id, role: user.role });
  redirect("/");
}

export async function logout() {
  await deleteSession();
  redirect("/login");
}
