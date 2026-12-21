import "server-only";
import { prisma } from "@/lib/prisma";
import type { BranchPrice } from "@/lib/catalog";

// Bỏ giá riêng trùng giá chung và chi nhánh không tồn tại
export async function cleanBranchPrices(prices: BranchPrice[], commonPrice: number): Promise<BranchPrice[]> {
  const different = new Map(prices.filter((p) => p.price !== commonPrice).map((p) => [p.branchId, p.price]));
  const known = await prisma.branch.findMany({ where: { id: { in: [...different.keys()] } }, select: { id: true } });
  return known.map((b) => ({ branchId: b.id, price: different.get(b.id)! }));
}
