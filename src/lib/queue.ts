import type { Position } from "@/generated/prisma/enums";

/** Ai nhận khách được: mọi thợ, trừ lễ tân và người không có chức danh */
export const canServe = (position: Position | null) => !!position && position !== "RECEPTIONIST";
