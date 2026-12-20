// Tạo và kiểm tra "vé" phiên đăng nhập (JWT ký bằng SESSION_SECRET).
// File này dùng được cả trong proxy lẫn server.
import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@/generated/prisma/enums";

export const SESSION_COOKIE = "db_session";
export const SESSION_DAYS = 7;

export type SessionPayload = {
  userId: string;
  role: Role;
  /** Khớp với User.sessionVersion; lệch là phiên đã bị thu hồi */
  ver: number;
};

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Thiếu SESSION_SECRET trong file .env");
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (typeof payload.userId !== "string" || typeof payload.role !== "string") return null;
    return {
      userId: payload.userId,
      role: payload.role as SessionPayload["role"],
      ver: typeof payload.ver === "number" ? payload.ver : -1,
    };
  } catch {
    return null;
  }
}
