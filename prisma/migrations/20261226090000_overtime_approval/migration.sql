-- CreateEnum
CREATE TYPE "OvertimeStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN     "earlyMinutes" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Bill" ADD COLUMN     "overtime" "OvertimeStatus",
ADD COLUMN     "overtimeAt" TIMESTAMP(3),
ADD COLUMN     "overtimeById" TEXT,
ADD COLUMN     "overtimeNote" TEXT;

-- AlterTable
ALTER TABLE "BillStaff" ADD COLUMN     "overtimeRate" INTEGER,
ADD COLUMN     "regularRate" INTEGER;

-- CreateIndex
CREATE INDEX "Bill_overtime_idx" ON "Bill"("overtime");

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_overtimeById_fkey" FOREIGN KEY ("overtimeById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

