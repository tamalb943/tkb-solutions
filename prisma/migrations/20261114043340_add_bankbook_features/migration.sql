-- AlterTable
ALTER TABLE "BankbookEntry" ADD COLUMN     "transferGroupId" TEXT;

-- AlterTable
ALTER TABLE "BusinessSetting" ADD COLUMN     "openingBankBalance" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CashbookEntry" ADD COLUMN     "transferGroupId" TEXT;

-- AlterTable
ALTER TABLE "UserProfile" ADD COLUMN     "canAddBankDeposit" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "canAddBankWithdrawal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "canDeleteBankbook" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "canEditBankbook" BOOLEAN NOT NULL DEFAULT false;
