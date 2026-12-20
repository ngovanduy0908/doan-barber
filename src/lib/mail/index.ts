// Gửi email. Chọn cách gửi bằng biến MAIL_PROVIDER trong .env:
//   gmail   -> gửi qua Gmail (cần GMAIL_USER + GMAIL_APP_PASSWORD)
//   resend  -> gửi qua Resend khi đã có tên miền (cần RESEND_API_KEY + MAIL_FROM)
//   (để trống) -> chế độ xem trước: không gửi thật, lưu email ra thư mục .mail-preview/
// Chỉ dùng ở phía server.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";
import { BRAND_NAME } from "@/lib/brand";

export type MailMessage = { to: string; subject: string; html: string; text: string };
export type MailResult = { ok: true; mode: "sent" | "preview"; previewFile?: string } | { ok: false; error: string };

const TIMEOUT_MS = 15_000;

export function mailMode(): "gmail" | "resend" | "preview" {
  const p = (process.env.MAIL_PROVIDER ?? "").trim().toLowerCase();
  return p === "gmail" || p === "resend" ? p : "preview";
}

export async function sendMail(msg: MailMessage): Promise<MailResult> {
  try {
    switch (mailMode()) {
      case "gmail":
        return await sendViaGmail(msg);
      case "resend":
        return await sendViaResend(msg);
      default:
        return await savePreview(msg);
    }
  } catch (e) {
    console.error("[mail] gửi thất bại:", e);
    return { ok: false, error: friendlyError(e) };
  }
}

// ───────────── Gmail ─────────────
let gmailTransport: Transporter | null = null;

async function sendViaGmail(msg: MailMessage): Promise<MailResult> {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, ""); // mật khẩu ứng dụng Google hay có dấu cách
  if (!user || !pass) return { ok: false, error: "Chưa cấu hình GMAIL_USER / GMAIL_APP_PASSWORD trong .env" };

  gmailTransport ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });

  await gmailTransport.sendMail({
    from: { name: process.env.MAIL_FROM_NAME?.trim() || BRAND_NAME, address: user },
    to: msg.to,
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
  });
  return { ok: true, mode: "sent" };
}

// ───────────── Resend (dùng khi đã có tên miền) ─────────────
async function sendViaResend(msg: MailMessage): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim(); // vd: no-reply@doanbarber.vn
  if (!key || !from) return { ok: false, error: "Chưa cấu hình RESEND_API_KEY / MAIL_FROM trong .env" };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${process.env.MAIL_FROM_NAME?.trim() || BRAND_NAME} <${from}>`,
      to: [msg.to],
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[mail] Resend lỗi", res.status, body);
    return { ok: false, error: `Dịch vụ email báo lỗi (${res.status})` };
  }
  return { ok: true, mode: "sent" };
}

// ───────────── Xem trước (chưa cấu hình gửi thật) ─────────────
async function savePreview(msg: MailMessage): Promise<MailResult> {
  const dir = path.join(process.cwd(), ".mail-preview");
  await mkdir(dir, { recursive: true });
  const safeTo = msg.to.replace(/[^a-z0-9@._-]/gi, "_");
  const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}_${safeTo}.html`);
  const header = `<!-- To: ${msg.to} | Subject: ${msg.subject} -->\n`;
  await writeFile(file, header + msg.html, "utf8");
  console.info(`[mail] Chế độ xem trước – chưa gửi thật. Đã lưu: ${file}`);
  return { ok: true, mode: "preview", previewFile: file };
}

function friendlyError(e: unknown): string {
  const err = e as { code?: string; responseCode?: number; name?: string };
  if (err?.code === "EAUTH" || err?.responseCode === 535) return "Gmail từ chối đăng nhập: kiểm tra GMAIL_USER và mật khẩu ứng dụng";
  if (err?.code === "EENVELOPE" || err?.responseCode === 550 || err?.responseCode === 553) return "Địa chỉ email người nhận không hợp lệ";
  if (err?.code === "ETIMEDOUT" || err?.code === "ECONNECTION" || err?.name === "TimeoutError") return "Không kết nối được máy chủ email (mạng chậm?)";
  return "Không gửi được email";
}
