"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** upTo: lúc danh sách được tải, để tin tới sau đó vẫn còn được báo */
export async function markNewsSeen(upTo: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  const at = new Date(upTo);
  if (Number.isNaN(+at) || at > new Date()) return { ok: false };
  await prisma.user.updateMany({ where: { id: user.id, OR: [{ newsSeenAt: null }, { newsSeenAt: { lt: at } }] }, data: { newsSeenAt: at } });
  revalidatePath("/");
  return { ok: true };
}
