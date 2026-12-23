-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'TRANSFER');

-- CreateEnum
CREATE TYPE "BillStatus" AS ENUM ('PAID', 'CANCELLED');

-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "staffCanBill" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "lastVisitAt" TIMESTAMP(3),
ADD COLUMN     "searchName" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Bill" (
    "id" TEXT NOT NULL,
    "clientKey" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "BillStatus" NOT NULL DEFAULT 'PAID',
    "customerId" TEXT,
    "subtotal" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "discountReason" TEXT,
    "total" INTEGER NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL,
    "transferRef" TEXT,
    "tip" INTEGER NOT NULL DEFAULT 0,
    "tipUserId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "cancelReason" TEXT,
    "cashCloseId" TEXT,
    "tipCloseId" TEXT,

    CONSTRAINT "Bill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillLine" (
    "id" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "sort" INTEGER NOT NULL,
    "serviceId" TEXT,
    "productId" TEXT,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" INTEGER NOT NULL,
    "levelExtra" INTEGER NOT NULL DEFAULT 0,
    "customerAsked" BOOLEAN NOT NULL DEFAULT false,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "BillLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillStaff" (
    "id" TEXT NOT NULL,
    "lineId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "position" "Position",
    "ratePercent" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "BillStaff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashClose" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedById" TEXT NOT NULL,
    "openingCash" INTEGER NOT NULL,
    "cashIn" INTEGER NOT NULL,
    "tipPaid" INTEGER NOT NULL,
    "expense" INTEGER NOT NULL,
    "expectedCash" INTEGER NOT NULL,
    "countedCash" INTEGER NOT NULL,
    "leftInDrawer" INTEGER NOT NULL,
    "note" TEXT,

    CONSTRAINT "CashClose_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "bankBin" TEXT,
    "bankAccount" TEXT,
    "bankAccountName" TEXT,
    "receiptWidth" INTEGER NOT NULL DEFAULT 80,
    "receiptNote" TEXT NOT NULL DEFAULT 'Cảm ơn quý khách, hẹn gặp lại!',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Bill_clientKey_key" ON "Bill"("clientKey");

-- CreateIndex
CREATE INDEX "Bill_customerId_idx" ON "Bill"("customerId");

-- CreateIndex
CREATE INDEX "Bill_cashCloseId_idx" ON "Bill"("cashCloseId");

-- CreateIndex
CREATE UNIQUE INDEX "Bill_branchId_businessDate_number_key" ON "Bill"("branchId", "businessDate", "number");

-- CreateIndex
CREATE INDEX "BillLine_billId_idx" ON "BillLine"("billId");

-- CreateIndex
CREATE INDEX "BillStaff_userId_idx" ON "BillStaff"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BillStaff_lineId_userId_key" ON "BillStaff"("lineId", "userId");

-- CreateIndex
CREATE INDEX "CashClose_branchId_closedAt_idx" ON "CashClose"("branchId", "closedAt");

-- CreateIndex
CREATE INDEX "Customer_lastVisitAt_idx" ON "Customer"("lastVisitAt");

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_tipUserId_fkey" FOREIGN KEY ("tipUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_cashCloseId_fkey" FOREIGN KEY ("cashCloseId") REFERENCES "CashClose"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_tipCloseId_fkey" FOREIGN KEY ("tipCloseId") REFERENCES "CashClose"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillLine" ADD CONSTRAINT "BillLine_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillLine" ADD CONSTRAINT "BillLine_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillLine" ADD CONSTRAINT "BillLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillStaff" ADD CONSTRAINT "BillStaff_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "BillLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillStaff" ADD CONSTRAINT "BillStaff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashClose" ADD CONSTRAINT "CashClose_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashClose" ADD CONSTRAINT "CashClose_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Luật tiền: số liệu sai thì database từ chối luôn
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_amounts" CHECK ("discount" BETWEEN 0 AND "subtotal" AND "total" = "subtotal" - "discount" AND "tip" >= 0);
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_tip_transfer" CHECK ("tip" = 0 OR ("tipUserId" IS NOT NULL AND "paymentMethod" = 'TRANSFER'));
ALTER TABLE "BillLine" ADD CONSTRAINT "BillLine_amounts" CHECK ("quantity" > 0 AND "amount" >= 0 AND "amount" = "unitPrice" * "quantity" - "discount");
ALTER TABLE "BillStaff" ADD CONSTRAINT "BillStaff_rate" CHECK ("ratePercent" BETWEEN 0 AND 100 AND "amount" >= 0);
ALTER TABLE "CashClose" ADD CONSTRAINT "CashClose_amounts" CHECK ("expectedCash" = "openingCash" + "cashIn" - "tipPaid" - "expense" AND "leftInDrawer" BETWEEN 0 AND "countedCash");
