import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { toDb, vnDate } from "@/lib/dates";

type Data = Pick<Prisma.QueueTicketUncheckedCreateInput, "customerName" | "phone" | "wantedStaffId" | "note" | "createdById">;

/** Cấp số thứ tự kế tiếp hôm nay. Hai người bấm cùng lúc thì xếp hàng, số không trùng */
export async function issueNumber(tx: Prisma.TransactionClient, branchId: string, data: Data) {
  await tx.$queryRaw`SELECT "id" FROM "Branch" WHERE "id" = ${branchId} FOR UPDATE`;
  const day = { branchId, businessDate: toDb(vnDate()) };
  const last = await tx.queueTicket.aggregate({ where: day, _max: { number: true } });
  const ahead = await tx.queueTicket.count({ where: { ...day, status: "WAITING" } });
  const ticket = await tx.queueTicket.create({ data: { ...day, ...data, number: (last._max.number ?? 0) + 1 }, select: { id: true, number: true } });
  return { ...ticket, ahead };
}
