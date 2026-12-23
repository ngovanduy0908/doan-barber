import type { Position, Role } from "@/generated/prisma/enums";

/** Ai nhận khách được: mọi thợ, trừ lễ tân và người không có chức danh */
export const canServe = (position: Position | null) => !!position && position !== "RECEPTIONIST";

type Person = { role: Role; position: Position | null };
/** Người lo việc phát số: quản lý, thu ngân, lễ tân */
const handsOutNumbers = (p: Person) => p.role !== "STAFF" || p.position === "RECEPTIONIST";

/** Thợ chỉ lấy số được khi hôm nay ở chi nhánh không có ai lo việc phát số (chưa có người hoặc đang nghỉ) */
export const canTakeNumber = (user: Person, roster: Person[]) => handsOutNumbers(user) || !roster.some(handsOutNumbers);
