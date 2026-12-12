ALTER TABLE "BepariInvoice"
ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "deletedById" UUID;

ALTER TABLE "PaikarInvoice"
ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "deletedById" UUID;

ALTER TYPE "AuditAction" ADD VALUE 'RESTORE';

DROP INDEX "PaikarInvoiceItem_saleId_key";

CREATE INDEX "PaikarInvoiceItem_saleId_idx"
ON "PaikarInvoiceItem"("saleId");