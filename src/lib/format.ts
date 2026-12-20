// Các hàm định dạng dùng chung

// "Nguyễn Văn Tuấn" -> "VT" (2 chữ cuối, hay dùng cho ảnh đại diện tên Việt)
export function initials(fullName: string): string {
  const parts = fullName.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const picked = parts.length === 1 ? [parts[0]] : parts.slice(-2);
  return picked.map((p) => p[0]).join("").toUpperCase();
}

// "0901234567" -> "0901 234 567"
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  if (phone.length === 11) return phone.replace(/^(\d{3})(\d{4})(\d{4})$/, "$1 $2 $3"); // số bàn: 028 3812 3456
  return phone.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");
}

export const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

// Ngày giờ kiểu Việt Nam: 20/12/2026 14:30
export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(d));
}
