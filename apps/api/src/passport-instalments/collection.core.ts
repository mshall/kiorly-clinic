import { createHash } from "node:crypto";
import { routeFor, type CollectionRoute } from "./channel-routing.core";
import { applyEvent, canStartCollection, type InstalmentPlan } from "./instalment-schedule.core";
import { PayError, type PayMode, type PayPort, type PayStatus } from "./pay-port";
import { resolveCollectionMode, type FlagReader } from "./real-money-guard.core";

export type CollectionStatus = "REQUESTED" | "PENDING" | "SUCCEEDED" | "FAILED" | "UNKNOWN";

/** Idempotent collection record. The Passport side of a payment: business reference plus the opaque Pay id. */
export type CollectionRecord = Readonly<{
  key: string;
  planId: string;
  seq: number;
  epoch: number;
  channel: "MARKETPLACE" | "STANDALONE";
  merchantModel: "STANDALONE" | "MARKETPLACE";
  merchantRef: string;
  payerHash: string;
  amountMinor: number;
  currency: string;
  payId: string | null;
  status: CollectionStatus;
  mode: PayMode;
}>;

export class CollectionError extends Error {
  constructor(
    public readonly code: "SELLER_NOT_ENABLED_FOR_PAY" | "INSTALMENT_NOT_COLLECTABLE" | "COLLECTION_IN_FLIGHT" | "IDEMPOTENCY_KEY_REUSED" | "ALREADY_COLLECTED",
    message: string,
  ) {
    super(message);
    this.name = "CollectionError";
  }
}

export interface CollectionRepo {
  /** Atomic: returns the existing record for the key, or stores and returns the new one. */
  insertIfAbsent(r: CollectionRecord): { record: CollectionRecord; created: boolean };
  update(r: CollectionRecord): void;
  forInstalment(planId: string, seq: number): readonly CollectionRecord[];
  all(): readonly CollectionRecord[];
}

export class InMemoryCollectionRepo implements CollectionRepo {
  private readonly m = new Map<string, CollectionRecord>();
  insertIfAbsent(r: CollectionRecord) {
    const ex = this.m.get(r.key);
    if (ex) return { record: ex, created: false };
    this.m.set(r.key, r);
    return { record: r, created: true };
  }
  update(r: CollectionRecord): void { this.m.set(r.key, r); }
  forInstalment(planId: string, seq: number) { return [...this.m.values()].filter((x) => x.planId === planId && x.seq === seq).sort((a, b) => a.epoch - b.epoch); }
  all() { return [...this.m.values()]; }
}

export const payerHash = (payerRef: string): string => createHash("sha256").update(payerRef).digest("hex").slice(0, 16);

/** `pi:<plan>:<seq>:<payerHash>:<channel>:<epoch>`: payer-bound, channel-bound, epoch moves only after a FAILED attempt (D2 memo PR-4 key). */
export const collectionKey = (planId: string, seq: number, payer: string, channel: string, epoch: number): string => `pi:${planId}:${seq}:${payer}:${channel}:${epoch}`;

/** Resolves the seller's collection merchant for the plan's channel. Returns null when the seller is not enabled: never falls back to another tenant or model. */
export type MerchantResolver = (plan: InstalmentPlan, route: CollectionRoute) => string | null;

export type CollectDeps = Readonly<{ repo: CollectionRepo; pay: PayPort; resolveMerchant: MerchantResolver; isFlagOn: FlagReader; requestedMode?: PayMode }>;

export type CollectResult = Readonly<{ plan: InstalmentPlan; record: CollectionRecord; replayed: boolean }>;

const toStatus = (s: PayStatus): CollectionStatus => s;

/**
 * Starts (or safely replays) the collection of one due instalment. Rules:
 * - the instalment must be DUE or OVERDUE (state machine); a pending or unknown attempt blocks a new one (fail closed);
 * - the same key never creates a second payment; the same key with another amount is refused;
 * - a new epoch (new key) exists only after the previous attempt is FAILED;
 * - an owner outage leaves the record REQUESTED with the SAME key, so a retry replays instead of duplicating.
 */
export async function collectInstalment(plan: InstalmentPlan, seq: number, d: CollectDeps): Promise<CollectResult> {
  const mode = resolveCollectionMode(d.requestedMode ?? "SYNTHETIC", d.pay.mode, d.isFlagOn);
  const ins = plan.instalments.find((x) => x.seq === seq);
  if (!ins) throw new RangeError(`instalment ${seq} does not exist`);
  const route = routeFor(plan.channel, plan.country);
  const merchantRef = d.resolveMerchant(plan, route);
  if (!merchantRef) throw new CollectionError("SELLER_NOT_ENABLED_FOR_PAY", "no enabled collection merchant for this seller and channel");

  const prior = d.repo.forInstalment(plan.planId, seq);
  const last = prior[prior.length - 1];
  const inFlight = last && (last.status === "REQUESTED" || last.status === "PENDING" || last.status === "UNKNOWN");
  if (last?.status === "SUCCEEDED" || ins.state === "COLLECTED") throw new CollectionError("ALREADY_COLLECTED", "instalment is already collected");

  const ph = payerHash(plan.payerRef);
  const epoch = last ? (last.status === "FAILED" ? last.epoch + 1 : last.epoch) : 0;
  const key = collectionKey(plan.planId, seq, ph, route.channel, epoch);

  // A REQUESTED record (owner outage) is retried with the same key; any other in-flight attempt blocks a new collection.
  if (inFlight && last.status !== "REQUESTED") throw new CollectionError("COLLECTION_IN_FLIGHT", `attempt ${last.key} is ${last.status}; reconcile before collecting again`);

  let current = plan;
  if (!inFlight) {
    if (!canStartCollection(ins.state) && !(ins.state === "FAILED" && last?.status === "FAILED")) {
      throw new CollectionError("INSTALMENT_NOT_COLLECTABLE", `instalment is ${ins.state}`);
    }
    if (ins.state === "FAILED") current = applyEvent(current, seq, "RETRY");
    current = applyEvent(current, seq, "COLLECTION_STARTED");
  }

  const fresh: CollectionRecord = {
    key, planId: plan.planId, seq, epoch, channel: route.channel, merchantModel: route.merchantModel, merchantRef, payerHash: ph,
    amountMinor: ins.amountMinor, currency: ins.currency, payId: null, status: "REQUESTED", mode,
  };
  const { record: rec } = d.repo.insertIfAbsent(fresh);
  if (rec.amountMinor !== ins.amountMinor || rec.currency !== ins.currency) throw new CollectionError("IDEMPOTENCY_KEY_REUSED", "same collection key with a different amount");
  if (rec.payId) return { plan: current, record: rec, replayed: true };

  try {
    const res = await d.pay.createPaymentLink({
      idempotencyKey: key, merchantRef, merchantModel: route.merchantModel, amountMinor: ins.amountMinor, currency: ins.currency,
      subjectRef: `${plan.planId}#${seq}`, payerHash: ph,
    });
    const saved: CollectionRecord = { ...rec, payId: res.payId, status: "PENDING" };
    d.repo.update(saved);
    return { plan: current, record: saved, replayed: res.replayed };
  } catch (e) {
    if (e instanceof PayError && e.code === "PAY_OWNER_UNAVAILABLE") {
      // Keep the record REQUESTED under the same key: the retry replays; no new key, no second link.
      return { plan: current, record: rec, replayed: false };
    }
    throw e;
  }
}

/** Applies an owner status fact to a record and its instalment. Duplicate and late facts are no-ops. Returns the updated plan. */
export function applyPayStatus(plan: InstalmentPlan, rec: CollectionRecord, status: PayStatus, repo: CollectionRepo, amountMinor: number): { plan: InstalmentPlan; record: CollectionRecord } {
  if (rec.status === "SUCCEEDED" || rec.status === "FAILED") return { plan, record: rec };
  if (status === "SUCCEEDED" && amountMinor !== rec.amountMinor) {
    // An owner amount that differs from the record is a reconciliation finding, never a collected instalment.
    const u: CollectionRecord = { ...rec, status: "UNKNOWN" };
    repo.update(u);
    return { plan: markUnknown(plan, rec.seq), record: u };
  }
  const record: CollectionRecord = { ...rec, status: toStatus(status) };
  repo.update(record);
  const cur = plan.instalments.find((x) => x.seq === rec.seq)!;
  if (status === "SUCCEEDED") return { plan: applyEvent(plan, rec.seq, "PAYMENT_CONFIRMED"), record };
  if (status === "FAILED") return { plan: applyEvent(plan, rec.seq, "PAYMENT_FAILED"), record };
  if (status === "UNKNOWN") return { plan: cur.state === "COLLECTION_PENDING" ? applyEvent(plan, rec.seq, "STATUS_UNKNOWN") : plan, record };
  return { plan, record };
}

function markUnknown(plan: InstalmentPlan, seq: number): InstalmentPlan {
  const cur = plan.instalments.find((x) => x.seq === seq)!;
  return cur.state === "COLLECTION_PENDING" ? applyEvent(plan, seq, "STATUS_UNKNOWN") : plan;
}
