import "server-only";
// Ai được lên phiếu ở chi nhánh nào, và hôm nay ai đang làm ở đó
import { prisma } from "@/lib/prisma";
import type { CurrentUser } from "@/lib/auth";
import { toDb, vnDate, vnTime } from "@/lib/dates";
import { dayPlan } from "@/lib/schedule";
import { getShopSetting } from "@/lib/shop-setting";
import { getWorkRules } from "@/lib/work-rules";
import type { Position, Role } from "@/generated/prisma/enums";

export type RosterPerson = { id: string; name: string; role: Role; position: Position | null; level: number | null; start: string; end: string };

export const planSelect = (date: string) => ({
  shifts: { where: { workDate: toDb(date) }, select: { branchId: true, startAt: true, endAt: true, note: true } },
  daysOff: { where: { offDate: toDb(date) }, select: { type: true, note: true } },
});
type PlanRow = {
  homeBranchId: string | null;
  shifts: { branchId: string; startAt: Date; endAt: Date; note: string | null }[];
  daysOff: Parameters<typeof dayPlan>[2][];
};
/** Lịch của một người vào ngày đã chọn ở planSelect */
export function planOf(u: PlanRow, rules: Awaited<ReturnType<typeof getWorkRules>>) {
  if (!u.homeBranchId) return null;
  const s = u.shifts[0];
  return dayPlan(u.homeBranchId, rules, u.daysOff[0], s && { branchId: s.branchId, start: vnTime(s.startAt), end: vnTime(s.endAt), note: s.note });
}

/** Người có ca ở chi nhánh, mặc định là hôm nay */
export async function getRoster(branchId: string, date = vnDate()): Promise<RosterPerson[]> {
  const [rules, users] = await Promise.all([
    getWorkRules(),
    prisma.user.findMany({
      where: { isActive: true, role: { not: "ADMIN" }, OR: [{ homeBranchId: branchId }, { shifts: { some: { branchId, workDate: toDb(date) } } }] },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, fullName: true, role: true, position: true, level: true, homeBranchId: true, ...planSelect(date) },
    }),
  ]);
  return users.flatMap((u) => {
    const plan = planOf(u, rules);
    return plan?.kind === "WORK" && plan.branchId === branchId ? [{ id: u.id, name: u.fullName, role: u.role, position: u.position, level: u.level, start: plan.start, end: plan.end }] : [];
  });
}

/** Lịch của một người vào một ngày */
export async function getPlanOf(userId: string, date: string) {
  const [rules, row] = await Promise.all([getWorkRules(), prisma.user.findUnique({ where: { id: userId }, select: { homeBranchId: true, ...planSelect(date) } })]);
  return row && planOf(row, rules);
}

type Access = { branches: { id: string; name: string }[]; reason: string | null };

/** Các chi nhánh người này làm việc hôm nay (dùng hàng chờ); rỗng thì reason nói vì sao */
export async function getQueueAccess(user: CurrentUser): Promise<{ branches: { id: string; name: string; staffCanBill: boolean }[]; reason: string | null }> {
  const select = { id: true, name: true, staffCanBill: true } as const;
  if (user.role === "ADMIN") {
    return { branches: await prisma.branch.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" }, select }), reason: "Chưa có chi nhánh nào đang hoạt động." };
  }

  let branchId = user.homeBranchId;
  if (user.role !== "MANAGER") {
    const [rules, row] = await Promise.all([
      getWorkRules(),
      prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { homeBranchId: true, ...planSelect(vnDate()) } }),
    ]);
    const plan = planOf(row, rules);
    if (plan?.kind !== "WORK") return { branches: [], reason: "Hôm nay bạn nghỉ theo lịch nên không dùng được trang này. Nếu bạn vẫn đi làm, nhờ quản lý sửa lịch." };
    branchId = plan.branchId;
  }
  const branch = branchId ? await prisma.branch.findFirst({ where: { id: branchId, isActive: true }, select }) : null;
  if (!branch) return { branches: [], reason: "Chi nhánh của bạn đang tạm đóng." };
  return { branches: [branch], reason: null };
}

/** Thợ tự lên phiếu được khi chi nhánh bật công tắc, hoặc đã tới giờ tính ngoài giờ (thu ngân có thể đã về) */
export const staffMayBill = (branch: { staffCanBill: boolean }, from: string, now = new Date()) => branch.staffCanBill || vnTime(now) >= from;

/** Các chi nhánh người này được lên phiếu lúc này */
export async function getBillingAccess(user: CurrentUser): Promise<Access> {
  const access = await getQueueAccess(user);
  if (user.role !== "STAFF" || !access.branches.length) return access;
  const { from } = (await getShopSetting()).afterHours;
  const blocked = access.branches.find((b) => !staffMayBill(b, from));
  return blocked ? { branches: [], reason: `${blocked.name} đang để thu ngân hoặc quản lý lên phiếu. Từ ${from} bạn tự lên phiếu được.` } : access;
}

/** Phiếu bị báo sai, chưa ai xử lý */
export const CANCEL_PENDING = { cancelAskedAt: { not: null }, cancelRefusedAt: null };

/** Phiếu người này được báo sai: thu ngân thì phiếu ở chi nhánh đang làm, thợ thì phiếu mình lên. Quản lý, Admin hủy thẳng */
export const askCancelScope = (user: { id: string; role: Role }, branches: { id: string }[]) =>
  user.role === "CASHIER" ? { branchId: { in: branches.map((b) => b.id) } } : { createdById: user.role === "STAFF" ? user.id : "__none__" };

/** Lọc phiếu người này được xem. Thợ chỉ thấy phiếu mình lên hoặc mình có làm */
export function billScope(user: { id: string; role: Role; homeBranchId: string | null }, branches: { id: string }[]) {
  if (user.role === "ADMIN") return {};
  if (user.role === "STAFF") return { OR: [{ createdById: user.id }, { lines: { some: { staff: { some: { userId: user.id } } } } }] };
  return { branchId: { in: [...new Set([...branches.map((b) => b.id), ...(user.homeBranchId ? [user.homeBranchId] : [])])] } };
}
