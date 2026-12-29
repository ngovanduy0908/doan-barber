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
  // Trên mạng: mỗi bản chạy của web chỉ giữ ít kết nối; database miễn phí hay ngủ nên chờ lâu hơn chút lúc nó thức dậy.
  const adapter = new PrismaPg({ connectionString, max: isLocal ? 1 : 5, ...(!isLocal && { idleTimeoutMillis: 5_000, connectionTimeoutMillis: 15_000 }) });
  return new PrismaClient({ adapter, transactionOptions: { maxWait: 10_000, ...(!isLocal && { timeout: 15_000 }) } });
}

const cached = globalForPrisma.prismaDev?.from === PrismaClient ? globalForPrisma.prismaDev.client : undefined;
if (!cached) void globalForPrisma.prismaDev?.client.$disconnect();

export const prisma = cached ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prismaDev = { client: prisma, from: PrismaClient };
