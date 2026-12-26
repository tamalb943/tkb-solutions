CREATE TYPE "ChangeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "BusinessSetting"
ADD COLUMN "historicalSalesEditingEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "historicalSalesRequireApproval" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "ChangeRequest" (
    "id" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "status" "ChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT NOT NULL,
    "oldData" JSONB,
    "proposedData" JSONB NOT NULL,
    "requestedById" UUID NOT NULL,
    "reviewedById" UUID,
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ChangeRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ChangeRequest_status_createdAt_idx"
ON "ChangeRequest"("status", "createdAt");

CREATE INDEX "ChangeRequest_requestedById_idx"
ON "ChangeRequest"("requestedById");

CREATE INDEX "ChangeRequest_entity_entityId_idx"
ON "ChangeRequest"("entity", "entityId");

CREATE INDEX "ChangeRequest_reviewedById_idx"
ON "ChangeRequest"("reviewedById");

ALTER TABLE "ChangeRequest"
ADD CONSTRAINT "ChangeRequest_requestedById_fkey"
FOREIGN KEY ("requestedById") REFERENCES "UserProfile"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ChangeRequest"
ADD CONSTRAINT "ChangeRequest_reviewedById_fkey"
FOREIGN KEY ("reviewedById") REFERENCES "UserProfile"("id")
ON DELETE SET NULL ON UPDATE CASCADE;