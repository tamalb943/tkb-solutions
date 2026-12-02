-- AlterTable
ALTER TABLE "UserProfile" ADD COLUMN     "canDeleteBepariPayments" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "canDeletePaikarPayments" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "canEditBepariPayments" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "canEditPaikarPayments" BOOLEAN NOT NULL DEFAULT false;
