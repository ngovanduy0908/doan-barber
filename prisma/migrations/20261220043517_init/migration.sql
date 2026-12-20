-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MANAGER', 'CASHIER', 'STAFF');

-- CreateEnum
CREATE TYPE "Position" AS ENUM ('MAIN_BARBER', 'ASSISTANT_BARBER', 'SHAMPOO', 'RECEPTIONIST');

-- CreateEnum
CREATE TYPE "ShiftType" AS ENUM ('REGULAR', 'TRANSFER');

-- CreateTable
CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "passwordHash" TEXT,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "role" "Role" NOT NULL DEFAULT 'STAFF',
    "position" "Position",
    "level" INTEGER,
    "isSystemAdmin" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "homeBranchId" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkShift" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "type" "ShiftType" NOT NULL DEFAULT 'REGULAR',
    "workDate" DATE NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "checkInAt" TIMESTAMP(3),
    "checkOutAt" TIMESTAMP(3),
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Service" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "branchId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceCommission" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "position" "Position" NOT NULL,
    "ratePercent" INTEGER NOT NULL,

    CONSTRAINT "ServiceCommission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "note" TEXT,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_homeBranchId_idx" ON "User"("homeBranchId");

-- CreateIndex
CREATE INDEX "WorkShift_branchId_workDate_idx" ON "WorkShift"("branchId", "workDate");

-- CreateIndex
CREATE INDEX "WorkShift_userId_workDate_idx" ON "WorkShift"("userId", "workDate");

-- CreateIndex
CREATE INDEX "Service_branchId_idx" ON "Service"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceCommission_serviceId_position_key" ON "ServiceCommission"("serviceId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_phone_key" ON "Customer"("phone");

-- CreateIndex
CREATE INDEX "Customer_branchId_idx" ON "Customer"("branchId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_homeBranchId_fkey" FOREIGN KEY ("homeBranchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkShift" ADD CONSTRAINT "WorkShift_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkShift" ADD CONSTRAINT "WorkShift_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkShift" ADD CONSTRAINT "WorkShift_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceCommission" ADD CONSTRAINT "ServiceCommission_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ───────── Luật chặn ở database (lớp bảo vệ cuối cùng) ─────────

-- Mọi quyền trừ ADMIN bắt buộc phải có chi nhánh gốc
ALTER TABLE "User" ADD CONSTRAINT "User_homeBranch_required"
  CHECK ("role" = 'ADMIN' OR "homeBranchId" IS NOT NULL);

-- Phải có ít nhất email hoặc số điện thoại để đăng nhập
ALTER TABLE "User" ADD CONSTRAINT "User_login_identifier_required"
  CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL);

-- Email lưu chữ thường, sđt dạng 0xxxxxxxxx
ALTER TABLE "User" ADD CONSTRAINT "User_email_lowercase"
  CHECK ("email" IS NULL OR "email" = lower("email"));
ALTER TABLE "User" ADD CONSTRAINT "User_phone_format"
  CHECK ("phone" IS NULL OR "phone" ~ '^0[0-9]{9}$');

-- Bậc thợ phải dương
ALTER TABLE "User" ADD CONSTRAINT "User_level_positive"
  CHECK ("level" IS NULL OR "level" > 0);

-- Chỉ được có đúng 1 tài khoản admin hệ thống
CREATE UNIQUE INDEX "User_single_system_admin" ON "User" ("isSystemAdmin") WHERE "isSystemAdmin";
ALTER TABLE "User" ADD CONSTRAINT "User_system_admin_is_admin"
  CHECK (NOT "isSystemAdmin" OR "role" = 'ADMIN');

-- Ca làm: giờ kết thúc sau giờ bắt đầu; ra ca sau vào ca
ALTER TABLE "WorkShift" ADD CONSTRAINT "WorkShift_time_order"
  CHECK ("endAt" > "startAt");
ALTER TABLE "WorkShift" ADD CONSTRAINT "WorkShift_check_order"
  CHECK ("checkOutAt" IS NULL OR ("checkInAt" IS NOT NULL AND "checkOutAt" > "checkInAt"));

-- Giá, thời lượng, % hoa hồng hợp lệ
ALTER TABLE "Service" ADD CONSTRAINT "Service_price_nonnegative" CHECK ("price" >= 0);
ALTER TABLE "Service" ADD CONSTRAINT "Service_duration_positive" CHECK ("durationMinutes" > 0);
ALTER TABLE "ServiceCommission" ADD CONSTRAINT "ServiceCommission_rate_range"
  CHECK ("ratePercent" BETWEEN 0 AND 100);
