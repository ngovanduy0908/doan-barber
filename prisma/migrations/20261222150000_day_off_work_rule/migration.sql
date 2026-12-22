-- CreateEnum
CREATE TYPE "DayOffType" AS ENUM ('MONTHLY', 'ANNUAL', 'UNPAID', 'ABSENT');

-- DropIndex
DROP INDEX "WorkShift_userId_workDate_idx";

-- CreateTable
CREATE TABLE "DayOff" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "offDate" DATE NOT NULL,
    "type" "DayOffType" NOT NULL,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DayOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkRule" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "workStart" TEXT NOT NULL DEFAULT '08:10',
    "workEnd" TEXT NOT NULL DEFAULT '20:00',
    "monthlyOffDays" INTEGER NOT NULL DEFAULT 4,
    "annualLeaveDays" INTEGER NOT NULL DEFAULT 12,
    "maxOffInRow" INTEGER NOT NULL DEFAULT 2,
    "noticeDays" INTEGER NOT NULL DEFAULT 3,
    "maxOffPerBranch" INTEGER NOT NULL DEFAULT 2,
    "avoidWeekend" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DayOff_offDate_idx" ON "DayOff"("offDate");

-- CreateIndex
CREATE UNIQUE INDEX "DayOff_userId_offDate_key" ON "DayOff"("userId", "offDate");

-- CreateIndex
CREATE UNIQUE INDEX "WorkShift_userId_workDate_key" ON "WorkShift"("userId", "workDate");

-- AddForeignKey
ALTER TABLE "DayOff" ADD CONSTRAINT "DayOff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DayOff" ADD CONSTRAINT "DayOff_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

