/** Giảm từ mức này trở lên thì báo Admin (đạt một trong hai) */
export const BIG_DISCOUNT = { percent: 20, amount: 100_000 };

export type ReviewItem = {
  id: string;
  kind: "CANCEL" | "DISCOUNT" | "GAP" | "RECOUNT" | "EXPENSE";
  title: string;
  /** Lệch quầy: âm là thiếu */
  amount: number;
  reason: string | null;
  detail: string;
  /** Dấu hiệu cần để ý nhất */
  flag: string | null;
  href: string;
  at: string;
  when?: string;
  who: string;
  whoId: string;
  branchId: string;
  branch: string;
  fresh: boolean;
};
