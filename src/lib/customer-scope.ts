import type { Role } from "@/generated/prisma/enums";

/** Admin thấy mọi khách; Quản lý, Thu ngân thấy khách đã tới chi nhánh mình */
export function customerScope(user: { role: Role; homeBranchId: string | null }) {
  if (user.role === "ADMIN") return {};
  const branchId = user.homeBranchId ?? "__none__";
  return { OR: [{ branchId }, { bills: { some: { branchId } } }] };
}
