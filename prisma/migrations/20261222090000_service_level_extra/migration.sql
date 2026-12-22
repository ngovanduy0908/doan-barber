-- CreateTable
CREATE TABLE "ServiceLevelExtra" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "ServiceLevelExtra_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ServiceLevelExtra_serviceId_level_key" ON "ServiceLevelExtra"("serviceId", "level");

-- AddForeignKey
ALTER TABLE "ServiceLevelExtra" ADD CONSTRAINT "ServiceLevelExtra_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

