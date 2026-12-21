// Tải danh sách 34 tỉnh thành + xã/phường (sau sáp nhập 7/2025) về src/data/vn-divisions.json.
// Chỉ cần chạy lại khi địa giới hành chính thay đổi: node scripts/update-divisions.mjs
import { writeFile } from "node:fs/promises";

const res = await fetch("https://provinces.open-api.vn/api/v2/?depth=2");
if (!res.ok) throw new Error(`API trả về ${res.status}`);
const provinces = await res.json();

const byName = (a, b) => a.name.localeCompare(b.name, "vi", { numeric: true });
const data = provinces
  .map((p) => ({
    code: p.code,
    name: p.name.replace(/^(Thành phố|Tỉnh)\s+/, ""),
    wards: p.wards.map((w) => ({ code: w.code, name: w.name })).sort(byName),
  }))
  .sort(byName);

const wards = data.reduce((n, p) => n + p.wards.length, 0);
if (data.length !== 34 || wards < 3000 || data.some((p) => !p.wards.length)) {
  throw new Error(`Dữ liệu có vẻ thiếu (${data.length} tỉnh, ${wards} xã/phường), không ghi đè.`);
}
await writeFile(new URL("../src/data/vn-divisions.json", import.meta.url), JSON.stringify(data));
console.log(`✔ ${data.length} tỉnh thành, ${wards} xã/phường`);
