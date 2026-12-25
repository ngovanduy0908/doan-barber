-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "checkInRadius" INTEGER NOT NULL DEFAULT 100;

-- AlterTable
ALTER TABLE "WorkRule" ADD COLUMN     "lateGrace" INTEGER NOT NULL DEFAULT 10;

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "branchId" TEXT NOT NULL,
    "inAt" TIMESTAMP(3) NOT NULL,
    "inMeters" INTEGER,
    "outAt" TIMESTAMP(3),
    "outMeters" INTEGER,
    "lateMinutes" INTEGER NOT NULL DEFAULT 0,
    "editedById" TEXT,
    "editNote" TEXT,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Attendance_branchId_date_idx" ON "Attendance"("branchId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_userId_date_key" ON "Attendance"("userId", "date");

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_times" CHECK ("outAt" IS NULL OR "outAt" >= "inAt");
