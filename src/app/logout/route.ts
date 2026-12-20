// Xóa phiên đăng nhập rồi về trang /login.
// Dùng khi "vé" còn hạn nhưng tài khoản đã bị khóa / xóa (tránh vòng lặp chuyển trang).
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/session-token";

export function GET(request: NextRequest) {
  const res = NextResponse.redirect(new URL("/login", request.url));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
