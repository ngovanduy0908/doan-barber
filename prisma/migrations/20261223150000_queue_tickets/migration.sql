-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('WAITING', 'SERVING', 'DONE', 'LEFT');

-- CreateTable
CREATE TABLE "QueueTicket" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'WAITING',
    "customerName" TEXT,
    "phone" TEXT,
    "note" TEXT,
    "wantedStaffId" TEXT,
    "staffId" TEXT,
    "startedAt" TIMESTAMP(3),
    "billId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QueueTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QueueTicket_billId_key" ON "QueueTicket"("billId");

-- CreateIndex
CREATE UNIQUE INDEX "QueueTicket_branchId_businessDate_number_key" ON "QueueTicket"("branchId", "businessDate", "number");

-- AddForeignKey
ALTER TABLE "QueueTicket" ADD CONSTRAINT "QueueTicket_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueTicket" ADD CONSTRAINT "QueueTicket_wantedStaffId_fkey" FOREIGN KEY ("wantedStaffId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueTicket" ADD CONSTRAINT "QueueTicket_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueTicket" ADD CONSTRAINT "QueueTicket_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueTicket" ADD CONSTRAINT "QueueTicket_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Đang làm hoặc đã xong thì phải có thợ và giờ bắt đầu
ALTER TABLE "QueueTicket" ADD CONSTRAINT "QueueTicket_started" CHECK ("status" IN ('WAITING', 'LEFT') OR ("startedAt" IS NOT NULL AND "staffId" IS NOT NULL));
