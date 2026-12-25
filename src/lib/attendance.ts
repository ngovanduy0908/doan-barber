import "server-only";
// Chấm công: ai được sửa cho ai, và tính đi muộn
import { prisma } from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth";
import { toMinutes } from "@/lib/appointments";
import { monthOf, toDb, vnTime } from "@/lib/dates";
import { canManage } from "@/lib/permissions";
import { getPlanOf } from "@/lib/pos-access";
import type { DayPlan } from "@/lib/schedule";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Người mà actor được ghi đi muộn, sửa chấm công ngày này: người mình quản lý, hoặc người được điều tới chi nhánh mình hôm đó */
export async function attendanceTarget(actor: CurrentUser, userId: string, date: string) {
  const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, fullName: true, role: true, homeBranchId: true, isSystemAdmin: true } });
  if (!target || target.role === "ADMIN") return { error: "Không tìm thấy nhân viên." };
  const plan: DayPlan | null = await getPlanOf(userId, date);
  const guestHere = actor.role === "MANAGER" && !!actor.homeBranchId && plan?.kind === "WORK" && plan.branchId === actor.homeBranchId && (target.role === "STAFF" || target.role === "CASHIER");
  if (!canManage(actor, target) && !guestHere) return { error: actor.id === userId ? "Bạn không tự sửa cho mình được, hãy nhờ Admin." : "Người này không thuộc chi nhánh của bạn." };
  const month = monthOf(date);
  if (await prisma.payrollLock.findUnique({ where: { month }, select: { month: true } })) return { error: `Tháng ${Number(month.slice(5))} đã chốt lương nên không sửa được.` };
  return { target, plan };
}

/** Số phút trễ; trong mức cho phép thì tính là 0 */
export function lateBy(at: Date, start: string, grace: number) {
  const minutes = toMinutes(vnTime(at)) - toMinutes(start);
  return minutes > grace ? minutes : 0;
}

/** Số phút về sớm, cùng mức cho phép với đi muộn */
export function earlyBy(at: Date, end: string, grace: number) {
  const minutes = toMinutes(end) - toMinutes(vnTime(at));
  return minutes > grace ? minutes : 0;
}

/** Ghi hoặc bỏ dòng đi muộn theo giờ vào ca. Nhớ khóa dòng User trước khi gọi */
export async function syncLate(tx: Tx, d: { userId: string; date: string; minutes: number; at: Date; actorId: string }) {
  const mark = { userId: d.userId, type: "LATE" as const, date: toDb(d.date) };
  await tx.payEntry.deleteMany({ where: mark });
  if (d.minutes) await tx.payEntry.create({ data: { ...mark, note: `Vào ca ${vnTime(d.at)}, trễ ${d.minutes} phút`, createdById: d.actorId } });
}
