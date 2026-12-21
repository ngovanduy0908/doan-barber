import { z } from "zod";

// Kết quả chung của các thao tác lưu dữ liệu
export type ActionResult = { ok: true; message: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const FORM_ERROR = "Kiểm tra lại các ô được đánh dấu đỏ.";

// Lỗi đầu tiên của mỗi ô, khóa là tên ô
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

const PRICE_ERROR = "Giá từ 1.000đ đến 100.000.000đ";
export const priceSchema = z.number({ error: "Nhập giá" }).int(PRICE_ERROR).min(1_000, PRICE_ERROR).max(100_000_000, PRICE_ERROR);
export const percentSchema = z.number({ error: "Nhập %" }).int("% phải là số nguyên").min(0, "Từ 0 đến 100").max(100, "Từ 0 đến 100");
export const branchPricesSchema = z.array(z.object({ branchId: z.string(), price: priceSchema })).max(200);
