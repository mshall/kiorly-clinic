import { randomUUID } from "node:crypto";
import { validateEvent } from "@kiorly/contracts";
import type { Prisma } from "@prisma/client";
import type { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import type { OutboxEventService } from "../messaging/outbox-event.service";
import type { PrismaService } from "../prisma/prisma.service";
import { wcProduct } from "../nurse/wc-shared-rows.service";

/**
 * contracts 1.64.0 `clinic.vertical_events` (launch-locked, OFF until VE-WC): the single switch for the Clinic to send the six vertical events (contracts 1.59.0)
 * of its Nurse and physiotherapy organisations to Kiorly; the event's `product` says which. Off (or no flag service, or a general clinic): nothing is queued.
 * Every payload is checked against the pinned contract before it is queued (a mismatch is a programming error, never sent).
 * SerialDispensed is Pharmacy's; the Clinic emits the other five.
 */
export const VERTICAL_EVENTS_FLAG = "clinic.vertical_events";
export const VERTICAL_EVENT = {
  BOOKING_HELD: "VerticalBookingHeld",
  BOOKING_HOLD_RESOLVED: "VerticalBookingHoldResolved",
  FORM_SUBMITTED: "FormSubmitted",
  INSURANCE_CLAIM_STATE_CHANGED: "InsuranceClaimStateChanged",
  ASSESSMENT_SCORED: "AssessmentScored",
} as const;
export type VerticalEventType = (typeof VERTICAL_EVENT)[keyof typeof VERTICAL_EVENT];
/** The aggregate type each contract fixes (the envelope's aggregateType is a constant per event). */
const AGGREGATE: Record<VerticalEventType, string> = {
  VerticalBookingHeld: "VerticalBookingHold",
  VerticalBookingHoldResolved: "VerticalBookingHold",
  FormSubmitted: "FormSubmission",
  InsuranceClaimStateChanged: "InsuranceClaim",
  AssessmentScored: "Assessment",
};

type Deps = { prisma: Pick<PrismaService, "tenant" | "tenantEntitlementOverride">; flags?: FeatureFlagsService; outbox?: OutboxEventService };

export async function emitVerticalEvent(
  deps: Deps,
  e: { tenantId: string; type: VerticalEventType; aggregateId: string; data: Record<string, unknown> },
  tx?: Prisma.TransactionClient,
): Promise<boolean> {
  if (!deps.outbox || !deps.flags) return false;
  const product = await wcProduct(deps.prisma, e.tenantId);
  if (product === "CLINIC") return false;
  const on = await deps.flags.evaluate(e.tenantId, VERTICAL_EVENTS_FLAG);
  if (!on.effective) return false;
  const aggregateType = AGGREGATE[e.type];
  const data = Object.fromEntries(Object.entries({ ...e.data, product, orgRef: e.tenantId }).filter(([, v]) => v !== undefined && v !== null));
  // the envelope exactly as OutboxDeliveryService.buildEnvelope sends it (the outbox injects aggregateType/aggregateId into data)
  const envelope = { eventId: randomUUID(), type: e.type, aggregateType, aggregateId: e.aggregateId, target: "KIORLY", occurredAt: new Date().toISOString(), data: { ...data, aggregateType, aggregateId: e.aggregateId } };
  const check = validateEvent(e.type, envelope);
  if (!check.valid) throw new Error(`${e.type} does not match the contract: ${check.errors.join("; ")}`);
  await deps.outbox.enqueueEvent({ tenantId: e.tenantId, type: e.type, aggregateType, aggregateId: e.aggregateId, payload: data }, tx);
  return true;
}
