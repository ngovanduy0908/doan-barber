import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// Dùng chung một kết nối database trong lúc dev (tránh mở quá nhiều kết nối khi web tự tải lại).
// Sau `prisma generate` lớp PrismaClient đổi -> tạo kết nối mới để nhận các cột vừa thêm.
const globalForPrisma = globalThis as unknown as { prismaDev?: { client: PrismaClient; from: typeof PrismaClient } };

function createClient() {
  const connectionString = process.env.DATABASE_URL!;
  // Database trên máy (`prisma dev`) trả lẫn kết quả giữa các kết nối khi có nhiều yêu cầu cùng lúc,
  // nên chỉ mở 1 kết nối, các yêu cầu tự xếp hàng. Database thật thì để mặc định.
  const isLocal = ["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname);
  const adapter = new PrismaPg({ connectionString, ...(isLocal && { max: 1 }) });
  return new PrismaClient({ adapter, ...(isLocal && { transactionOptions: { maxWait: 10_000 } }) });
}

const cached = globalForPrisma.prismaDev?.from === PrismaClient ? globalForPrisma.prismaDev.client : undefined;
if (!cached) void globalForPrisma.prismaDev?.client.$disconnect();

export const prisma = cached ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prismaDev = { client: prisma, from: PrismaClient };
