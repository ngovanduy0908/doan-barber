import type { ProductCategory, StockMovementType } from "@/generated/prisma/enums";
import type { BranchPrice } from "@/lib/catalog";

export type ProductRow = {
  id: string;
  name: string;
  category: ProductCategory;
  brand: string | null;
  price: number;
  costPrice: number | null; // luôn null với người không phải Admin
  commissionPercent: number;
  lowStockAt: number;
  isActive: boolean;
  branchPrices: BranchPrice[];
  stocks: { branchId: string; quantity: number }[]; // chỉ các chi nhánh người xem được thấy
};

export type StockHistoryRow = {
  id: string;
  type: StockMovementType;
  change: number;
  balance: number;
  note: string | null;
  branchName: string;
  byName: string | null;
  createdAt: string;
};
