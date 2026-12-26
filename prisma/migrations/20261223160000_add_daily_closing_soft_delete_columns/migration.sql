ALTER TABLE "DailyClosing"
ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "deletedById" UUID;

CREATE INDEX IF NOT EXISTS "DailyClosing_deletedAt_idx"
ON "DailyClosing"("deletedAt");