// Dữ liệu ban đầu. Chạy: npm run db:seed (chạy lại nhiều lần vẫn an toàn)
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/password";
import { normalizePhone } from "../src/lib/phone";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

// 1) Tài khoản ADMIN cố định từ .env: luôn tồn tại, luôn là ADMIN, không thuộc chi nhánh
async function ensureSystemAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const phone = process.env.ADMIN_PHONE ? normalizePhone(process.env.ADMIN_PHONE) : null;
  const password = process.env.ADMIN_PASSWORD;
  if ((!email && !phone) || !password) {
    throw new Error("Thiếu ADMIN_EMAIL / ADMIN_PHONE / ADMIN_PASSWORD trong file .env");
  }

  const data = {
    fullName: "Quản trị Đoàn Barber",
    email: email ?? null,
    phone,
    passwordHash: await hashPassword(password),
    role: "ADMIN" as const,
    isSystemAdmin: true,
    isActive: true,
    homeBranchId: null,
  };

  const existing = await prisma.user.findFirst({ where: { isSystemAdmin: true } });
  if (existing) {
    // Chạy lại seed = cứu hộ admin: đặt lại mật khẩu theo .env, gỡ khóa đăng nhập, đăng xuất phiên cũ
    await prisma.user.update({
      where: { id: existing.id },
      data: { ...data, failedLoginCount: 0, loginLockedUntil: null, sessionVersion: { increment: 1 } },
    });
    console.log("✔ Đã cập nhật tài khoản admin theo .env");
  } else {
    await prisma.user.create({ data });
    console.log("✔ Đã tạo tài khoản admin từ .env");
  }
}

// 2) Dữ liệu mẫu: chỉ tạo khi database chưa có chi nhánh nào
async function seedSampleData() {
  if (await prisma.branch.findFirst()) {
    console.log("• Đã có chi nhánh, bỏ qua dữ liệu mẫu.");
    return;
  }

  const branch = await prisma.branch.create({
    data: { name: "Đoàn Barber - Chi nhánh 1", address: "(cập nhật địa chỉ)" },
  });

  const services = [
    { name: "Cắt tóc nam", price: 80000, durationMinutes: 30, rates: { MAIN_BARBER: 40 } },
    { name: "Cắt + gội + sấy", price: 120000, durationMinutes: 45, rates: { MAIN_BARBER: 35, SHAMPOO: 15 } },
    { name: "Gội + massage", price: 60000, durationMinutes: 20, rates: { SHAMPOO: 30 } },
    { name: "Cạo mặt", price: 40000, durationMinutes: 15, rates: { MAIN_BARBER: 30, ASSISTANT_BARBER: 30 } },
    { name: "Uốn tóc", price: 350000, durationMinutes: 90, rates: { MAIN_BARBER: 30, ASSISTANT_BARBER: 10 } },
    { name: "Nhuộm tóc", price: 300000, durationMinutes: 90, rates: { MAIN_BARBER: 30, ASSISTANT_BARBER: 10 } },
  ] as const;

  for (const s of services) {
    await prisma.service.create({
      data: {
        name: s.name,
        price: s.price,
        durationMinutes: s.durationMinutes,
        branchId: branch.id,
        commissions: {
          create: Object.entries(s.rates).map(([position, ratePercent]) => ({
            position: position as "MAIN_BARBER" | "ASSISTANT_BARBER" | "SHAMPOO",
            ratePercent,
          })),
        },
      },
    });
  }

  // Nhân viên mẫu (chưa có mật khẩu nên chưa đăng nhập được)
  await prisma.user.createMany({
    data: [
      { fullName: "Thợ chính (mẫu)", phone: "0911000001", role: "MANAGER", position: "MAIN_BARBER", level: 2, homeBranchId: branch.id },
      { fullName: "Thợ phụ (mẫu)", phone: "0911000002", role: "STAFF", position: "ASSISTANT_BARBER", level: 1, homeBranchId: branch.id },
      { fullName: "Thợ gội (mẫu)", phone: "0911000003", role: "STAFF", position: "SHAMPOO", homeBranchId: branch.id },
      { fullName: "Thu ngân (mẫu)", phone: "0911000004", role: "CASHIER", position: "RECEPTIONIST", homeBranchId: branch.id },
    ],
  });

  console.log("✔ Đã tạo chi nhánh, 6 dịch vụ kèm hoa hồng, 4 nhân viên mẫu.");
}

async function main() {
  await ensureSystemAdmin();
  await seedSampleData();
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
