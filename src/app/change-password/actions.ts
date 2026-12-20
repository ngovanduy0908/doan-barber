"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createSession, getCurrentUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";

export type ChangePwState = { error?: string; field?: "current" | "next" | "confirm"; at?: number } | undefined;

export async function changePassword(_prev: ChangePwState, formData: FormData): Promise<ChangePwState> {
  const user = await getCurrentUser({ allowMustChange: true });
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const fail = (error: string, field: NonNullable<ChangePwState>["field"]) => ({ error, field, at: Date.now() });

  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!row?.passwordHash) return fail("Tài khoản chưa có mật khẩu.", "current");

  // Đổi tự nguyện thì phải nhập mật khẩu hiện tại; lần đầu (mật khẩu tạm) thì vừa nhập lúc đăng nhập rồi
  if (!user.mustChangePassword && !(await verifyPassword(current, row.passwordHash))) {
    return fail("Mật khẩu hiện tại không đúng.", "current");
  }
  if (next.length < 6) return fail("Mật khẩu mới ít nhất 6 ký tự.", "next");
  if (next.length > 64) return fail("Mật khẩu mới tối đa 64 ký tự.", "next");
  if (/^(\d)\1+$/.test(next) || ["123456", "1234567", "12345678", "654321"].includes(next)) {
    return fail("Mật khẩu quá dễ đoán, chọn mật khẩu khác.", "next");
  }
  if (await verifyPassword(next, row.passwordHash)) return fail("Mật khẩu mới phải khác mật khẩu cũ.", "next");
  if (next !== confirm) return fail("Nhập lại mật khẩu không khớp.", "confirm");

  // Đổi mật khẩu -> các thiết bị khác bị đăng xuất, thiết bị này nhận phiên mới
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(next), mustChangePassword: false, sessionVersion: { increment: 1 } },
    select: { role: true, sessionVersion: true },
  });
  await createSession({ userId: user.id, role: updated.role, ver: updated.sessionVersion });
  redirect("/?pwchanged=1");
}
