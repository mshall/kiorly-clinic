-- F-03: additive, nullable, no backfill. Horizon anchor for replayed DEAD outbox rows.
ALTER TABLE "OutboxEvent" ADD COLUMN IF NOT EXISTS "horizonStartedAt" TIMESTAMP(3);
