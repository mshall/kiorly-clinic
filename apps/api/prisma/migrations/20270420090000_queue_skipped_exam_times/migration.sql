-- Slice C (CM12 queue wait estimate): additive only.
ALTER TYPE "AppointmentQueueStage" ADD VALUE IF NOT EXISTS 'SKIPPED';
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "examStartedAt" TIMESTAMP(3);
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "examEndedAt" TIMESTAMP(3);
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "skippedAt" TIMESTAMP(3);
