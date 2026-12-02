-- CreateTable
CREATE TABLE "PaikarInvoice" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "paikarId" TEXT NOT NULL,
    "invoiceType" "InvoiceType" NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ISSUED',
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaikarInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaikarInvoiceItem" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "fishName" TEXT NOT NULL,
    "grossWeight" DECIMAL(14,3) NOT NULL,
    "bostaWeight" DECIMAL(14,3) NOT NULL,
    "netWeight" DECIMAL(14,3) NOT NULL,
    "ratePerKg" DECIMAL(14,2) NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "saleDate" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaikarInvoiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaikarInvoice_invoiceNumber_key" ON "PaikarInvoice"("invoiceNumber");

-- CreateIndex
CREATE INDEX "PaikarInvoice_paikarId_issuedAt_idx" ON "PaikarInvoice"("paikarId", "issuedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PaikarInvoiceItem_saleId_key" ON "PaikarInvoiceItem"("saleId");

-- CreateIndex
CREATE INDEX "PaikarInvoiceItem_invoiceId_idx" ON "PaikarInvoiceItem"("invoiceId");

-- AddForeignKey
ALTER TABLE "PaikarInvoice" ADD CONSTRAINT "PaikarInvoice_paikarId_fkey" FOREIGN KEY ("paikarId") REFERENCES "Paikar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaikarInvoice" ADD CONSTRAINT "PaikarInvoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "UserProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaikarInvoiceItem" ADD CONSTRAINT "PaikarInvoiceItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "PaikarInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaikarInvoiceItem" ADD CONSTRAINT "PaikarInvoiceItem_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
