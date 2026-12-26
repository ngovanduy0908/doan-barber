-- AlterTable
ALTER TABLE "Bill" ADD COLUMN     "cancelAskReason" TEXT,
ADD COLUMN     "cancelAskedAt" TIMESTAMP(3),
ADD COLUMN     "cancelAskedById" TEXT,
ADD COLUMN     "cancelRefusedAt" TIMESTAMP(3),
ADD COLUMN     "cancelRefusedById" TEXT,
ADD COLUMN     "cancelRefusedNote" TEXT;

-- CreateTable
CREATE TABLE "CashCount" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "counted" INTEGER NOT NULL,
    "expected" INTEGER NOT NULL,
    "closeId" TEXT,

    CONSTRAINT "CashCount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CashCount_branchId_closeId_idx" ON "CashCount"("branchId", "closeId");

-- CreateIndex
CREATE INDEX "Bill_cancelAskedAt_idx" ON "Bill"("cancelAskedAt");

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_cancelAskedById_fkey" FOREIGN KEY ("cancelAskedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_cancelRefusedById_fkey" FOREIGN KEY ("cancelRefusedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashCount" ADD CONSTRAINT "CashCount_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashCount" ADD CONSTRAINT "CashCount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashCount" ADD CONSTRAINT "CashCount_closeId_fkey" FOREIGN KEY ("closeId") REFERENCES "CashClose"("id") ON DELETE SET NULL ON UPDATE CASCADE;

