-- AlterTable
ALTER TABLE "Bill" ADD COLUMN     "reopenedTicketId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "reviewedAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "Bill" ADD CONSTRAINT "Bill_reopenedTicketId_fkey" FOREIGN KEY ("reopenedTicketId") REFERENCES "QueueTicket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

