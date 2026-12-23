import type { Position, Role } from "@/generated/prisma/enums";

/** Ai nhận khách được: mọi thợ, trừ lễ tân và người không có chức danh */
export const canServe = (position: Position | null) => !!position && position !== "RECEPTIONIST";

type Person = { role: Role; position: Position | null };
/** Người điều phối hàng chờ (quản lý, thu ngân, lễ tân, Admin): bấm được cho mọi khách, mọi thợ. Thợ chỉ bấm được khách của mình */
export const runsQueue = (p: Person) => p.role !== "STAFF" || p.position === "RECEPTIONIST";

/**
 * Thợ có được lấy số không, theo người đi làm hôm nay:
 * có thu ngân, lễ tân thì không; chỉ có quản lý thì tùy công tắc "Thợ tự lên phiếu" (tắt = quản lý kiêm thu ngân); không có ai thì được.
 */
export const canTakeNumber = (user: Person, roster: Person[], branch: { staffCanBill: boolean }) => {
  if (runsQueue(user)) return true;
  const desk = roster.filter(runsQueue);
  return desk.length === 0 || (branch.staffCanBill && desk.every((p) => p.role === "MANAGER"));
};
