-- CreateTable
CREATE TABLE "BankAccount" (
    "id" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "branchName" TEXT NOT NULL,
    "bepariId" TEXT,
    "paikarId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BankAccount_bepariId_idx" ON "BankAccount"("bepariId");

-- CreateIndex
CREATE INDEX "BankAccount_paikarId_idx" ON "BankAccount"("paikarId");

-- CreateIndex
CREATE INDEX "BankAccount_accountNumber_idx" ON "BankAccount"("accountNumber");

-- AddForeignKey
ALTER TABLE "BankAccount" ADD CONSTRAINT "BankAccount_bepariId_fkey" FOREIGN KEY ("bepariId") REFERENCES "Bepari"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankAccount" ADD CONSTRAINT "BankAccount_paikarId_fkey" FOREIGN KEY ("paikarId") REFERENCES "Paikar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Ensure each bank account belongs to exactly one owner
ALTER TABLE "BankAccount"
ADD CONSTRAINT "BankAccount_exactly_one_owner_check"
CHECK (
    ("bepariId" IS NOT NULL AND "paikarId" IS NULL)
    OR
    ("bepariId" IS NULL AND "paikarId" IS NOT NULL)
);
