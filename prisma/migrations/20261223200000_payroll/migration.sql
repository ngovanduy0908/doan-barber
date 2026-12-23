-- CreateEnum
CREATE TYPE "PayEntryType" AS ENUM ('BONUS', 'ADVANCE', 'PENALTY', 'LATE');

-- AlterTable
ALTER TABLE "Bill" ADD COLUMN     "afterHours" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "attendanceBonus" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ShopSetting" ADD COLUMN     "afterHoursFrom" TEXT NOT NULL DEFAULT '20:00',
ADD COLUMN     "afterHoursPercent" INTEGER NOT NULL DEFAULT 80;

-- CreateTable
CREATE TABLE "StaffPay" (
    "userId" TEXT NOT NULL,
    "baseSalary" INTEGER,
    "startDate" DATE,
    "endDate" DATE,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffPay_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "PayEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "PayEntryType" NOT NULL,
    "date" DATE NOT NULL,
    "amount" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollLock" (
    "month" TEXT NOT NULL,
    "lockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedById" TEXT NOT NULL,

    CONSTRAINT "PayrollLock_pkey" PRIMARY KEY ("month")
);

-- CreateTable
CREATE TABLE "PaySlip" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "net" INTEGER NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "PaySlip_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PayEntry_date_idx" ON "PayEntry"("date");

-- CreateIndex
CREATE UNIQUE INDEX "PaySlip_month_userId_key" ON "PaySlip"("month", "userId");

-- AddForeignKey
ALTER TABLE "StaffPay" ADD CONSTRAINT "StaffPay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayEntry" ADD CONSTRAINT "PayEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayEntry" ADD CONSTRAINT "PayEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollLock" ADD CONSTRAINT "PayrollLock_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaySlip" ADD CONSTRAINT "PaySlip_month_fkey" FOREIGN KEY ("month") REFERENCES "PayrollLock"("month") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaySlip" ADD CONSTRAINT "PaySlip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "PayEntry" ADD CONSTRAINT "PayEntry_amount" CHECK (("type" = 'LATE' AND "amount" = 0) OR ("type" <> 'LATE' AND "amount" > 0));
ALTER TABLE "StaffPay" ADD CONSTRAINT "StaffPay_values" CHECK ("baseSalary" >= 0 AND ("endDate" IS NULL OR "startDate" IS NULL OR "endDate" >= "startDate"));
ALTER TABLE "ShopSetting" ADD CONSTRAINT "ShopSetting_afterHours" CHECK ("afterHoursPercent" BETWEEN 0 AND 100);
