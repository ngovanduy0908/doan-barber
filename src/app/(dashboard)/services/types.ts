import type { Position, ServiceCategory } from "@/generated/prisma/enums";
import type { BranchPrice, LevelExtra } from "@/lib/catalog";

export type ServiceRow = {
  id: string;
  name: string;
  category: ServiceCategory;
  price: number;
  isPriceFrom: boolean;
  durationMinutes: number;
  isActive: boolean;
  commissions: { position: Position; ratePercent: number }[];
  branchPrices: BranchPrice[];
  levelExtras: LevelExtra[]; // cộng thêm khi khách chọn thợ bậc cao, xếp từ bậc thấp
};
