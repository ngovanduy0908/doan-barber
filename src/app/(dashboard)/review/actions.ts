"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { REVIEW_ROLES } from "@/lib/permissions";
import type { ActionResult } from "@/lib/validation";

/** upTo: lúc danh sách được tải, để việc mới phát sinh sau đó vẫn còn được báo */
export async function markSeen(upTo: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!REVIEW_ROLES.includes(user.role)) return { ok: false, error: "Chỉ Admin dùng được mục này." };
  const at = new Date(upTo);
  if (Number.isNaN(+at) || at > new Date()) return { ok: false, error: "Tải lại trang rồi thử lại." };
  await prisma.user.updateMany({ where: { id: user.id, OR: [{ reviewedAt: null }, { reviewedAt: { lt: at } }] }, data: { reviewedAt: at } });
  revalidatePath("/");
  revalidatePath("/review");
  return { ok: true, message: "Đã xem hết." };
}
