-- CreateEnum
CREATE TYPE "PaikarAllocationType" AS ENUM ('SALE', 'OPENING_BALANCE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentMethod" ADD VALUE 'BANK_TRANSFER';
ALTER TYPE "PaymentMethod" ADD VALUE 'MOBILE_BANKING';

-- CreateTable
CREATE TABLE "PaikarPaymentAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "saleId" TEXT,
    "allocationType" "PaikarAllocationType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaikarPaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaikarPaymentAllocation_paymentId_idx" ON "PaikarPaymentAllocation"("paymentId");

-- CreateIndex
CREATE INDEX "PaikarPaymentAllocation_saleId_idx" ON "PaikarPaymentAllocation"("saleId");

-- AddForeignKey
ALTER TABLE "PaikarPaymentAllocation" ADD CONSTRAINT "PaikarPaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "PaikarPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaikarPaymentAllocation" ADD CONSTRAINT "PaikarPaymentAllocation_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
