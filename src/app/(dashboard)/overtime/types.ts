import type { OvertimeStatus } from "@/generated/prisma/enums";

export type OvertimeRow = {
  id: string;
  code: string;
  day: string;
  branchId: string;
  branch: string;
  status: OvertimeStatus;
  createdBy: string;
  startedAt: string;
  createdAt: string;
  work: string;
  total: number;
  staff: { name: string; regular: number; overtime: number }[];
  /** Vì sao nên xem kỹ */
  flag: string | null;
  decided: string | null;
  note: string | null;
};
