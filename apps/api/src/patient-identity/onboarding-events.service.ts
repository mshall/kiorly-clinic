import { Injectable, Logger } from "@nestjs/common";
import { OnboardingChannel, OnboardingStage } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export interface OnboardingEventInput {
  tenantId: string;
  clinicId?: string | null;
  channel: OnboardingChannel;
  stage: OnboardingStage;
  durationMs?: number | null;
  matchOutcome?: string | null;
  corrected?: boolean | null;
  duplicateConfirmed?: boolean | null;
  /** A NEW patient chart came out of this event. Default true. */
  created?: boolean;
  /** KIORLY or STANDALONE. */
  origin?: "KIORLY" | "STANDALONE" | null;
  /** Opaque id of the submission, invite or import job. Never a patient id. */
  refId?: string | null;
  count?: number;
}

export const MAX_EVENT_DURATION_MS = 24 * 3_600_000;
const MATCH_OUTCOMES = new Set(["VERIFIED_EXISTING", "POSSIBLE_MATCH", "CONFLICT", "NO_MATCH", "INSUFFICIENT_INFO"]);

/**
 * Writes onboarding analytics events. An event holds NO personal data: channel, stage, timing, match outcome, flags and an opaque reference.
 * Recording never throws into the flow it observes. Events are recorded whether or not the analytics flag is ON, so history is complete when it is switched on.
 */
@Injectable()
export class OnboardingEventsService {
  private readonly log = new Logger(OnboardingEventsService.name);
  constructor(private readonly prisma: PrismaService) {}

  async record(e: OnboardingEventInput): Promise<void> {
    try {
      const d = e.durationMs;
      await this.prisma.onboardingEvent.create({
        data: {
          tenantId: e.tenantId,
          clinicId: e.clinicId ?? null,
          channel: e.channel,
          stage: e.stage,
          durationMs: typeof d === "number" && Number.isFinite(d) && d >= 0 ? Math.min(Math.round(d), MAX_EVENT_DURATION_MS) : null,
          matchOutcome: e.matchOutcome && MATCH_OUTCOMES.has(e.matchOutcome) ? e.matchOutcome : null,
          corrected: e.corrected ?? null,
          duplicateConfirmed: e.duplicateConfirmed ?? null,
          created: e.created ?? true,
          origin: e.origin ?? null,
          refId: e.refId ?? null,
          count: Math.max(1, Math.min(1_000_000, Math.round(e.count ?? 1))),
        },
      });
    } catch (err) {
      this.log.warn(`onboarding event not recorded: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Adds what staff learned at review time (match outcome, correction, confirmed duplicate) to the COMPLETED event of one submission. */
  async annotateCompleted(tenantId: string, refId: string, patch: { matchOutcome?: string | null; corrected?: boolean | null; duplicateConfirmed?: boolean | null; created?: boolean }): Promise<void> {
    try {
      await this.prisma.onboardingEvent.updateMany({
        where: { tenantId, refId, stage: OnboardingStage.COMPLETED },
        data: {
          ...(patch.matchOutcome !== undefined ? { matchOutcome: patch.matchOutcome && MATCH_OUTCOMES.has(patch.matchOutcome) ? patch.matchOutcome : null } : {}),
          ...(patch.corrected !== undefined ? { corrected: patch.corrected } : {}),
          ...(patch.duplicateConfirmed !== undefined ? { duplicateConfirmed: patch.duplicateConfirmed } : {}),
          ...(patch.created !== undefined ? { created: patch.created } : {}),
        },
      });
    } catch (err) {
      this.log.warn(`onboarding event not annotated: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
