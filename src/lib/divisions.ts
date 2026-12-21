// Tỉnh thành, xã/phường (sau sáp nhập 7/2025) – chỉ dùng phía server.
// Form phía trình duyệt tự tải file JSON khi mở, xem use-divisions.ts
import "server-only";
import data from "@/data/vn-divisions.json";

export function findDivision(provinceCode: number | null, wardCode: number | null) {
  const province = data.find((p) => p.code === provinceCode) ?? null;
  const ward = province?.wards.find((w) => w.code === wardCode) ?? null;
  return { province, ward };
}

// "42 Đàm Quang Trung, Phường Long Biên, Hà Nội"
export function fullAddress(b: { address: string | null; provinceCode: number | null; wardCode: number | null }) {
  const { province, ward } = findDivision(b.provinceCode, b.wardCode);
  return [b.address, ward?.name, province?.name].filter(Boolean).join(", ") || null;
}
