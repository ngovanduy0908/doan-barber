import "server-only";
import { prisma } from "@/lib/prisma";
import type { BankAccount } from "@/lib/vietqr";

export async function getShopSetting() {
  const row = await prisma.shopSetting.findUnique({ where: { id: 1 } });
  const bank: BankAccount | null = row?.bankBin && row.bankAccount && row.bankAccountName ? { bin: row.bankBin, account: row.bankAccount, name: row.bankAccountName } : null;
  // Trùng với @default trong schema.prisma
  return { bank, receiptWidth: row?.receiptWidth ?? 80, receiptNote: row?.receiptNote ?? "Cảm ơn quý khách, hẹn gặp lại!", afterHours: { from: row?.afterHoursFrom ?? "20:00", percent: row?.afterHoursPercent ?? 80 } };
}
