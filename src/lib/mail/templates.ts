// Mẫu email gửi cho nhân viên. Viết bằng bảng + style trực tiếp để hiển thị đúng trên Gmail, Outlook, điện thoại.
import { BRAND_NAME, BRAND_SLOGAN } from "@/lib/brand";
import type { MailMessage } from "./index";

const GOLD = "#c9a24a";
const DARK = "#141414";

export function appUrl() {
  return (process.env.APP_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

type TempPasswordMail = {
  to: string;
  fullName: string;
  password: string;
  loginIds: string[]; // số điện thoại / email dùng để đăng nhập
  branchName?: string | null;
  jobTitle?: string | null; // chức danh hoặc quyền
  mustChangePassword: boolean;
  kind: "welcome" | "reset";
};

export function tempPasswordEmail(d: TempPasswordMail): MailMessage {
  const loginUrl = `${appUrl()}/login`;
  const firstName = d.fullName.trim().split(/\s+/).pop() ?? d.fullName;
  const subject =
    d.kind === "welcome"
      ? `Chào mừng ${firstName} đến với ${BRAND_NAME} – thông tin đăng nhập`
      : `${BRAND_NAME} – mật khẩu tạm mới của bạn`;
  const intro =
    d.kind === "welcome"
      ? `Chào mừng bạn gia nhập đội ngũ <b>${esc(BRAND_NAME)}</b>${d.branchName ? ` tại <b>${esc(d.branchName)}</b>` : ""}${d.jobTitle ? ` với vai trò <b>${esc(d.jobTitle)}</b>` : ""}. Dưới đây là thông tin đăng nhập hệ thống quản lý của tiệm.`
      : `Quản lý vừa đặt lại mật khẩu tài khoản <b>${esc(BRAND_NAME)}</b> của bạn. Mật khẩu cũ không còn dùng được nữa.`;
  const note = d.mustChangePassword
    ? "Đây là <b>mật khẩu tạm</b>. Lần đăng nhập đầu tiên, hệ thống sẽ yêu cầu bạn đặt mật khẩu riêng."
    : "Hãy giữ mật khẩu này cẩn thận. Bạn có thể đổi mật khẩu bất cứ lúc nào trong menu tài khoản.";

  const idRows = d.loginIds
    .map((id) => row("Tên đăng nhập", `<span style="font-family:Consolas,Menlo,monospace">${esc(id)}</span>`))
    .join("");

  const html = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f2efe9;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#222">
<div style="display:none;max-height:0;overflow:hidden">Mật khẩu ${d.mustChangePassword ? "tạm " : ""}đăng nhập ${esc(BRAND_NAME)} của bạn</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2efe9;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.06)">
  <tr><td style="background:${DARK};padding:28px 28px 22px;text-align:center">
    <div style="font-size:24px;font-weight:700;letter-spacing:1px;color:${GOLD}">✂ ${esc(BRAND_NAME)}</div>
    <div style="margin-top:6px;font-size:13px;color:#bdb6a6;font-style:italic">${esc(BRAND_SLOGAN)}</div>
  </td></tr>
  <tr><td style="padding:28px">
    <p style="margin:0 0 12px;font-size:16px">Xin chào <b>${esc(d.fullName)}</b>,</p>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#444">${intro}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eee;border-radius:10px;font-size:14px">
      ${idRows}
      ${row("Mật khẩu", `<span style="font-family:Consolas,Menlo,monospace;font-size:22px;font-weight:700;letter-spacing:6px;color:${DARK}">${esc(d.password)}</span>`, true)}
    </table>
    <p style="margin:16px 0 24px;font-size:13px;line-height:1.6;color:#555">${note}</p>
    <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td style="border-radius:8px;background:${GOLD}">
      <a href="${esc(loginUrl)}" style="display:inline-block;padding:12px 28px;font-size:15px;font-weight:600;color:${DARK};text-decoration:none">Đăng nhập ngay</a>
    </td></tr></table>
    <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#888">Không chia sẻ mật khẩu cho bất kỳ ai, kể cả người tự xưng là quản lý. Nếu bạn không phải ${esc(d.fullName)}, vui lòng bỏ qua email này.</p>
  </td></tr>
  <tr><td style="background:#faf8f4;padding:14px 28px;text-align:center;font-size:12px;color:#999">Email tự động từ hệ thống quản lý ${esc(BRAND_NAME)} – vui lòng không trả lời.</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    `Xin chào ${d.fullName},`,
    "",
    d.kind === "welcome" ? `Chào mừng bạn gia nhập ${BRAND_NAME}.` : `Mật khẩu tài khoản ${BRAND_NAME} của bạn vừa được đặt lại.`,
    "",
    ...d.loginIds.map((id) => `Tên đăng nhập: ${id}`),
    `Mật khẩu: ${d.password}`,
    "",
    d.mustChangePassword ? "Đây là mật khẩu tạm, lần đăng nhập đầu bạn sẽ đặt mật khẩu riêng." : "Hãy giữ mật khẩu này cẩn thận.",
    `Đăng nhập: ${loginUrl}`,
    "",
    "Không chia sẻ mật khẩu cho bất kỳ ai.",
  ].join("\n");

  return { to: d.to, subject, html, text };
}

function row(label: string, value: string, last = false) {
  const border = last ? "" : "border-bottom:1px solid #eee;";
  return `<tr><td style="${border}padding:12px 14px;color:#888;width:120px">${label}</td><td style="${border}padding:12px 14px">${value}</td></tr>`;
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
