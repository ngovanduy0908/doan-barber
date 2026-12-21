// Bảng giá của tiệm (12/2026). Chỉ nhập khi database chưa có dịch vụ / sản phẩm nào.
//
// Hoa hồng là mức KHỞI ĐIỂM cho kiểu "lương cứng + hoa hồng", chủ tiệm chỉnh lại trên web:
//  - Thợ chính 25% dịch vụ thường, 15% hóa chất (tin tuyển dụng: ~25% dịch vụ, 10–20% hóa chất)
//  - Thợ phụ 5% hóa chất, sản phẩm 10%: ước lượng, chưa tìm được số liệu công khai
import type { PrismaClient } from "../src/generated/prisma/client";
import type { Position, ProductCategory, ServiceCategory } from "../src/generated/prisma/enums";

type Rates = Partial<Record<Position, number>>;
const CUT: Rates = { MAIN_BARBER: 25 };
const CHEMICAL: Rates = { MAIN_BARBER: 15, ASSISTANT_BARBER: 5 };
const ANYONE: Rates = { MAIN_BARBER: 25, ASSISTANT_BARBER: 25, SHAMPOO: 25 }; // ai làm người đó hưởng

const SERVICES: { name: string; category: ServiceCategory; price: number; durationMinutes: number; rates: Rates }[] = [
  { name: "Cắt tóc", category: "CUT", price: 60_000, durationMinutes: 30, rates: CUT },
  { name: "Cắt trẻ em", category: "CUT", price: 50_000, durationMinutes: 30, rates: CUT },
  { name: "Xả tóc", category: "CUT", price: 10_000, durationMinutes: 10, rates: ANYONE },
  { name: "Nhuộm đen", category: "CHEMICAL", price: 150_000, durationMinutes: 45, rates: CHEMICAL },
  { name: "Tẩy tóc", category: "CHEMICAL", price: 200_000, durationMinutes: 90, rates: CHEMICAL },
  { name: "Nhuộm màu", category: "CHEMICAL", price: 250_000, durationMinutes: 90, rates: CHEMICAL },
  { name: "Uốn tóc", category: "CHEMICAL", price: 250_000, durationMinutes: 90, rates: CHEMICAL },
  { name: "Lấy ráy tai", category: "CARE", price: 40_000, durationMinutes: 15, rates: ANYONE },
  { name: "Tẩy da chết", category: "CARE", price: 20_000, durationMinutes: 15, rates: ANYONE },
];

const PRODUCTS: { name: string; category: ProductCategory; brand?: string; price: number }[] = [
  { name: "Sáp REUZEL nhỏ 290k", category: "WAX", brand: "Reuzel", price: 290_000 },
  { name: "Sáp REUZEL 550k", category: "WAX", brand: "Reuzel", price: 550_000 },
  { name: "Sáp REUZEL 580k", category: "WAX", brand: "Reuzel", price: 580_000 },
  { name: "Sáp Gatsby", category: "WAX", brand: "Gatsby", price: 250_000 },
  { name: "Gôm to", category: "SPRAY", price: 120_000 },
  { name: "Gôm nhỏ", category: "SPRAY", price: 90_000 },
  { name: "AURANE", category: "OTHER", brand: "Aurane", price: 200_000 },
];

export async function seedCatalog(prisma: PrismaClient) {
  if (!(await prisma.service.findFirst())) {
    for (const { rates, ...s } of SERVICES) {
      await prisma.service.create({
        data: { ...s, commissions: { create: Object.entries(rates).map(([p, ratePercent]) => ({ position: p as Position, ratePercent })) } },
      });
    }
    console.log(`✔ Đã nhập ${SERVICES.length} dịch vụ`);
  }
  if (!(await prisma.product.findFirst())) {
    for (const p of PRODUCTS) await prisma.product.create({ data: p });
    console.log(`✔ Đã nhập ${PRODUCTS.length} sản phẩm`);
  }
}
