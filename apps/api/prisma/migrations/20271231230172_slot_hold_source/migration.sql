-- W172 (AH-C2.c G-05): additive source on slot holds. Holds live minutes, so the default (MARKETPLACE, the only channel before direct holds) is the backfill.
CREATE TYPE "SlotHoldSource" AS ENUM ('MARKETPLACE', 'DIRECT');
ALTER TABLE "SlotHold" ADD COLUMN "source" "SlotHoldSource" NOT NULL DEFAULT 'MARKETPLACE';
