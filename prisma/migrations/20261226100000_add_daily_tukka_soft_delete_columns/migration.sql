ALTER TABLE "DailyTukka"
ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "deletedById" UUID;

CREATE INDEX IF NOT EXISTS "DailyTukka_deletedAt_idx"
ON "DailyTukka"("deletedAt");