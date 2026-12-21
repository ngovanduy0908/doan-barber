// Tên và màu của các nhóm dịch vụ, sản phẩm
import type { ProductCategory, ServiceCategory, StockMovementType } from "@/generated/prisma/enums";

export type CategoryStyle = { label: string; bar: string; badge: string };

export const SERVICE_CATEGORY: Record<ServiceCategory, CategoryStyle> = {
  CUT: { label: "Cắt & xả", bar: "bg-blue-500", badge: "bg-blue-100 text-blue-900" },
  CHEMICAL: { label: "Uốn, nhuộm, tẩy", bar: "bg-rose-500", badge: "bg-rose-100 text-rose-900" },
  CARE: { label: "Chăm sóc", bar: "bg-amber-400", badge: "bg-amber-100 text-amber-900" },
  COMBO: { label: "Combo", bar: "bg-emerald-500", badge: "bg-emerald-100 text-emerald-900" },
};

export const PRODUCT_CATEGORY: Record<ProductCategory, CategoryStyle> = {
  WAX: { label: "Sáp", bar: "bg-violet-500", badge: "bg-violet-100 text-violet-900" },
  SPRAY: { label: "Gôm", bar: "bg-sky-500", badge: "bg-sky-100 text-sky-900" },
  HAIR_CARE: { label: "Dầu gội, dưỡng tóc", bar: "bg-teal-500", badge: "bg-teal-100 text-teal-900" },
  TOOL: { label: "Dụng cụ", bar: "bg-orange-400", badge: "bg-orange-100 text-orange-900" },
  OTHER: { label: "Khác", bar: "bg-stone-400", badge: "bg-stone-200 text-stone-800" },
};

export const STOCK_MOVEMENT_LABEL: Record<StockMovementType, string> = { RECEIVE: "Nhập hàng", COUNT: "Kiểm kho", SALE: "Bán hàng" };

export type BranchPrice = { branchId: string; price: number };

/** Giá đang áp dụng ở một chi nhánh: giá riêng nếu có, không thì giá chung */
export function priceAt(item: { price: number; branchPrices: BranchPrice[] }, branchId: string | null) {
  return item.branchPrices.find((p) => p.branchId === branchId)?.price ?? item.price;
}
