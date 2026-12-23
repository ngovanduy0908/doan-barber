"use server";

// Hàng chờ: lấy số, bắt đầu làm, trả về hàng chờ, khách về. Thanh toán nằm ở pos/actions.ts
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { toDb, vnDate } from "@/lib/dates";
import { normalizePhone } from "@/lib/phone";
import { getQueueAccess, getRoster } from "@/lib/pos-access";
import { canServe, canTakeNumber, runsQueue } from "@/lib/queue";
import { fieldErrorsOf, FORM_ERROR, type ActionResult } from "@/lib/validation";

const takeSchema = z.object({
  branchId: z.string(),
  name: z.string().trim().max(80, "Tên quá dài"),
  phone: z.string().trim(),
  wantedStaffId: z.string().nullable(),
  note: z.string().trim().max(200, "Quá dài"),
});
export type TakeInput = z.input<typeof takeSchema>;
export type TakeResult = { ok: true; id: string; number: number; ahead: number } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export async function takeNumber(input: TakeInput): Promise<TakeResult> {
  const user = await getCurrentUser();
  const parsed = takeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const access = await getQueueAccess(user);
  const branch = access.branches.find((b) => b.id === d.branchId);
  if (!branch) return { ok: false, error: access.reason ?? "Bạn không lấy số được ở chi nhánh này." };
  const roster = await getRoster(d.branchId);
  if (!canTakeNumber(user, roster, branch)) return { ok: false, error: `Hôm nay ${branch.name} có quản lý, thu ngân hoặc lễ tân lấy số cho khách.` };
  const phone = d.phone ? normalizePhone(d.phone) : null;
  if (d.phone && !phone) return { ok: false, error: FORM_ERROR, fieldErrors: { phone: "Số điện thoại chưa đúng" } };
  if (d.wantedStaffId && !roster.some((p) => p.id === d.wantedStaffId && canServe(p.position))) {
    return { ok: false, error: FORM_ERROR, fieldErrors: { wantedStaffId: "Thợ này hôm nay không có ca ở đây" } };
  }

  const day = { branchId: d.branchId, businessDate: toDb(vnDate()) };
  const result = await prisma.$transaction(async (tx) => {
    // Hai người bấm cùng lúc thì xếp hàng, số không trùng
    await tx.$queryRaw`SELECT "id" FROM "Branch" WHERE "id" = ${d.branchId} FOR UPDATE`;
    const known = phone && !d.name ? await tx.customer.findUnique({ where: { phone }, select: { fullName: true } }) : null;
    const last = await tx.queueTicket.aggregate({ where: day, _max: { number: true } });
    const ahead = await tx.queueTicket.count({ where: { ...day, status: "WAITING" } });
    const { id, number } = await tx.queueTicket.create({
      data: {
        ...day,
        number: (last._max.number ?? 0) + 1,
        customerName: d.name || known?.fullName || null,
        phone,
        wantedStaffId: d.wantedStaffId,
        note: d.note || null,
        createdById: user.id,
      },
      select: { id: true, number: true },
    });
    return { id, number, ahead };
  });
  revalidatePath("/queue");
  return { ok: true, ...result };
}

/** Số thứ tự hôm nay ở chi nhánh người này đang làm */
async function findTicket(id: string) {
  const user = await getCurrentUser();
  const [access, ticket] = await Promise.all([
    getQueueAccess(user),
    prisma.queueTicket.findFirst({ where: { id, businessDate: toDb(vnDate()) }, select: { id: true, number: true, branchId: true } }),
  ]);
  if (!ticket || !access.branches.some((b) => b.id === ticket.branchId)) return null;
  return { ...ticket, onlyFor: runsQueue(user) ? null : user.id };
}
/** Khách đang chờ mà thợ này nhận được: khách chọn mình hoặc ai cũng được */
const waitingFor = (staffId: string | null) => (staffId ? { OR: [{ wantedStaffId: null }, { wantedStaffId: staffId }] } : {});
const NOT_FOUND = { ok: false, error: "Không tìm thấy số này trong hàng chờ hôm nay." } as const;
const CHANGED = { ok: false, error: "Số này là khách của thợ khác hoặc vừa có người đổi. Danh sách đã được tải lại." } as const;

export async function startTicket(id: string, staffId: string): Promise<ActionResult> {
  const ticket = await findTicket(id);
  if (!ticket) return NOT_FOUND;
  if (ticket.onlyFor && staffId !== ticket.onlyFor) return { ok: false, error: "Bạn chỉ bắt đầu làm được cho chính mình. Muốn chuyển thợ thì nhờ thu ngân hoặc quản lý." };
  const person = (await getRoster(ticket.branchId)).find((p) => p.id === staffId && canServe(p.position));
  if (!person) return { ok: false, error: "Thợ này hôm nay không có ca ở đây." };
  const { count } = await prisma.queueTicket.updateMany({ where: { id, status: "WAITING", ...waitingFor(ticket.onlyFor) }, data: { status: "SERVING", staffId, startedAt: new Date() } });
  revalidatePath("/queue");
  return count ? { ok: true, message: `Số ${ticket.number}: ${person.name} bắt đầu làm.` } : CHANGED;
}

const MOVES = {
  /** Bấm nhầm bắt đầu */
  back: { from: "SERVING", data: { status: "WAITING", staffId: null, startedAt: null }, text: "về lại hàng chờ" },
  leave: { from: "WAITING", data: { status: "LEFT" }, text: "đã bỏ khỏi hàng chờ" },
  restore: { from: "LEFT", data: { status: "WAITING" }, text: "về lại hàng chờ" },
} as const;
export type Move = keyof typeof MOVES;

export async function moveTicket(id: string, move: Move): Promise<ActionResult> {
  const step = Object.hasOwn(MOVES, move) ? MOVES[move] : null;
  const ticket = step && (await findTicket(id));
  if (!ticket) return NOT_FOUND;
  const own = move === "back" ? (ticket.onlyFor ? { staffId: ticket.onlyFor } : {}) : waitingFor(ticket.onlyFor);
  const { count } = await prisma.queueTicket.updateMany({ where: { id, status: step.from, ...own }, data: step.data });
  revalidatePath("/queue");
  return count ? { ok: true, message: `Số ${ticket.number} ${step.text}.` } : CHANGED;
}
