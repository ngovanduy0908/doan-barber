"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { billCode, commissionOf } from "@/lib/billing";
import { fromDb, monthOf } from "@/lib/dates";
import { OVERTIME_ROLES, overtimeScope } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import type { ActionResult } from "@/lib/validation";

const input = z.object({ id: z.string(), seen: z.enum(["PENDING", "APPROVED", "REJECTED"]), approve: z.boolean(), note: z.string().trim().max(200, "Tối đa 200 ký tự") });
export type DecideInput = z.input<typeof input>;

/** Duyệt hoặc không duyệt mức ngoài giờ. Đã quyết rồi vẫn đổi được, miễn là tháng chưa chốt lương */
export async function decideOvertime(raw: DecideInput): Promise<ActionResult> {
  const actor = await getCurrentUser();
  if (!OVERTIME_ROLES.includes(actor.role)) return { ok: false, error: "Bạn không có quyền duyệt phiếu ngoài giờ." };
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!d.approve && !d.note) return { ok: false, error: "Ghi lý do để thợ biết." };
  const found = await prisma.bill.findFirst({ where: { id: d.id, ...overtimeScope(actor) }, select: { branchId: true } });
  if (!found) return { ok: false, error: "Bạn không duyệt được phiếu này." };

  const result = await prisma.$transaction(async (tx): Promise<ActionResult> => {
    await tx.$queryRaw`SELECT "id" FROM "Branch" WHERE "id" = ${found.branchId} FOR UPDATE`;
    const bill = await tx.bill.findUniqueOrThrow({ where: { id: d.id }, include: { lines: { include: { staff: true } } } });
    const date = fromDb(bill.businessDate);
    const code = billCode(date, bill.number);
    if (bill.status !== "PAID") return { ok: false, error: `Phiếu ${code} đã bị hủy.` };
    if (bill.overtime !== d.seen) return { ok: false, error: `Phiếu ${code} vừa được người khác xử lý.` };
    if (await tx.payrollLock.findUnique({ where: { month: monthOf(date) } })) return { ok: false, error: `Tháng ${Number(date.slice(5, 7))} đã chốt lương nên không đổi được.` };
    for (const line of bill.lines)
      for (const s of line.staff) {
        const rate = d.approve ? s.overtimeRate : s.regularRate;
        if (rate !== null) await tx.billStaff.update({ where: { id: s.id }, data: { ratePercent: rate, amount: commissionOf(line.amount, rate) } });
      }
    await tx.bill.update({
      where: { id: d.id },
      data: { afterHours: d.approve, overtime: d.approve ? "APPROVED" : "REJECTED", overtimeById: actor.id, overtimeAt: new Date(), overtimeNote: d.note || null },
    });
    return { ok: true, message: d.approve ? `Đã duyệt phiếu ${code}, thợ hưởng mức ngoài giờ.` : `Phiếu ${code} giữ hoa hồng mức thường.` };
  });
  revalidatePath("/", "layout");
  return result;
}
