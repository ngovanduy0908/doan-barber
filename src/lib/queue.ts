import type { Position, Role } from "@/generated/prisma/enums";

/** Ai nhận khách được: mọi thợ, trừ lễ tân và người không có chức danh */
export const canServe = (position: Position | null) => !!position && position !== "RECEPTIONIST";

/** Ai phát số cho khách: thu ngân, quản lý, lễ tân. Thợ chỉ khi chi nhánh không có thu ngân (bật "Thợ tự lên phiếu") */
export const canTakeNumber = (user: { role: Role; position: Position | null }, branch: { staffCanBill: boolean }) =>
  user.role !== "STAFF" || user.position === "RECEPTIONIST" || branch.staffCanBill;
