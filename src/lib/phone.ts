// Chuẩn hóa số điện thoại Việt Nam về dạng 0xxxxxxxxx
// Chấp nhận: 0901 234 567, 0901.234.567, +84901234567, 84901234567
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/[\s.\-()]/g, "");
  if (digits.startsWith("+84")) digits = "0" + digits.slice(3);
  else if (digits.startsWith("84") && digits.length === 11) digits = "0" + digits.slice(2);
  return /^0\d{9}$/.test(digits) ? digits : null;
}

export function isEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim());
}

// Số điện thoại cửa hàng: di động 10 số hoặc bàn 11 số (vd 028 3812 3456)
export function normalizeShopPhone(input: string): string | null {
  let digits = input.replace(/[\s.\-()]/g, "");
  if (digits.startsWith("+84")) digits = "0" + digits.slice(3);
  return /^0\d{9,10}$/.test(digits) ? digits : null;
}
