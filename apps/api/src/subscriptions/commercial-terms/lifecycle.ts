/**
 * D-Y commercial terms: the subscription lifecycle state machine (trial -> active -> paused -> cancelled, renewal, package change).
 *
 * Pure decisions (`decide*`) plus one orchestrator (`executeCommand`) over a tenant-scoped store port. Behind a switch: with `terms.enabled` false every
 * command is refused and nothing is stored. No payment, no tax, no refund and no messaging happens here: the engine emits EVENTS (a period started with
 * its quote, a package changed with its proration) that the existing billing code can consume once this is wired; wiring is a separate, flagged step.
 *
 * Guarantees (all tested with synthetic data):
 *  - Idempotent: a command id is applied once; a replay returns the stored result and writes nothing; the same id with a different payload is refused.
 *    A refused command is not remembered (the same id may succeed when the state allows it). TICK is naturally idempotent (NOOP when nothing is due).
 *  - Tenant isolation: the store is keyed by tenant; a command can only see its own tenant's subscription (NOT_FOUND otherwise); command ids are per tenant.
 *  - Audit: one append-only entry per applied command (from, to, actor, terms fingerprint, event types).
 *  - Optimistic concurrency: a lost race is refused (CONCURRENT_UPDATE), changes nothing and can be retried with the same command id.
 *  - Money: exact integer minor units, rounding documented in pricing.ts.
 */
import { createHash } from "node:crypto";
import { addBillingInterval, prorateChange, quotePeriod, trialEndsAt, type PriceQuote, type Proration } from "./pricing";
import { VersionConflict, type CommercialSubscriptionStore } from "./store";
import { termsFingerprint, type BillingIntervalName, type CommercialTerms } from "./terms-config";

export type SubscriptionStatus = "TRIALING" | "ACTIVE" | "PAUSED" | "CANCELLED";
export type Actor = { kind: "USER" | "SYSTEM"; id: string };

export interface CommercialSubscription {
  tenantId: string;
  id: string;
  status: SubscriptionStatus;
  packageId: string;
  interval: BillingIntervalName;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  pausedAt: string | null;
  resumeAt: string | null;
  pendingChange: { packageId: string; interval: BillingIntervalName } | null;
  version: number;
}

interface Base { tenantId: string; subscriptionId: string; commandId: string; at: string; actor: Actor }
export type Command =
  | (Base & { type: "START"; packageId: string; interval: BillingIntervalName })
  | (Base & { type: "PAUSE"; resumeAt?: string })
  | (Base & { type: "RESUME" })
  | (Base & { type: "CANCEL"; timing: "PERIOD_END" | "IMMEDIATE" })
  | (Base & { type: "UNDO_CANCEL" })
  | (Base & { type: "SET_AUTO_RENEW"; value: boolean })
  | (Base & { type: "CHANGE_PACKAGE"; packageId: string; interval: BillingIntervalName; timing?: "IMMEDIATE" | "PERIOD_END" })
  | (Base & { type: "TICK" });

export type EventType =
  | "SUBSCRIPTION_STARTED" | "TRIAL_ENDED" | "PERIOD_STARTED" | "PAUSED" | "RESUMED" | "CANCEL_SCHEDULED" | "CANCEL_UNDONE" | "CANCELLED"
  | "AUTO_RENEW_CHANGED" | "PACKAGE_CHANGE_SCHEDULED" | "PACKAGE_CHANGE_CANCELLED" | "PACKAGE_CHANGED";
export interface DomainEvent {
  type: EventType;
  at: string;
  reason?: string;
  periodStart?: string;
  periodEnd?: string;
  trialEndsAt?: string;
  pausedMs?: number;
  packageId?: string;
  interval?: BillingIntervalName;
  quote?: PriceQuote;
  proration?: Proration;
}

export type RejectReason =
  | "TERMS_DISABLED" | "INVALID_COMMAND" | "NOT_FOUND" | "ALREADY_EXISTS" | "TERMINAL_STATE" | "INVALID_STATE" | "PRICE_UNAVAILABLE" | "IDEMPOTENCY_KEY_REUSED"
  | "CONCURRENT_UPDATE" | "PAUSE_DISABLED" | "PAUSE_NOT_ALLOWED_IN_TRIAL" | "PAUSE_TOO_LONG" | "RESUME_NOT_AFTER_PAUSE" | "PERIOD_ENDED_TICK_FIRST"
  | "IMMEDIATE_CANCEL_NOT_ALLOWED" | "NO_CHANGE" | "INTERVAL_CHANGE_AT_PERIOD_END" | "IMMEDIATE_NOT_ALLOWED_WHILE_PAUSED";

export interface CommandResult { outcome: "APPLIED" | "NOOP" | "REPLAYED" | "REJECTED"; reason?: RejectReason; state: CommercialSubscription | null; events: DomainEvent[] }

export interface AuditEntry {
  seq: number; tenantId: string; subscriptionId: string; commandId: string; command: Command["type"]; actor: Actor; at: string;
  from: SubscriptionStatus | null; to: SubscriptionStatus; termsFingerprint: string; eventTypes: EventType[];
}

export interface LifecycleContext {
  terms: CommercialTerms;
  /** LIST price of one period of a package in minor units, or null when the catalogue has none. The catalogue is not owned by this module. */
  priceOf(packageId: string, interval: BillingIntervalName): number | null;
}

type Decision = { outcome: "APPLIED"; state: CommercialSubscription; events: DomainEvent[] } | { outcome: "NOOP"; state: CommercialSubscription | null; events: [] } | { outcome: "REJECTED"; reason: RejectReason; state: null; events: [] };

const reject = (reason: RejectReason): Decision => ({ outcome: "REJECTED", reason, state: null, events: [] });
const noop = (state: CommercialSubscription | null): Decision => ({ outcome: "NOOP", state, events: [] });
const iso = (d: Date) => d.toISOString();
const D = (s: string) => new Date(s);
const MAX_CATCH_UP_PERIODS = 24;

function quoteFor(ctx: LifecycleContext, packageId: string, interval: BillingIntervalName): PriceQuote | null {
  const list = ctx.priceOf(packageId, interval);
  return list === null || !Number.isSafeInteger(list) || list < 0 ? null : quotePeriod({ terms: ctx.terms, interval, listMinor: list });
}
const monthsOf = (i: BillingIntervalName) => (i === "ANNUAL" ? 12 : 1);

export function decideStart(existing: CommercialSubscription | null, cmd: Extract<Command, { type: "START" }>, ctx: LifecycleContext): Decision {
  if (existing) return reject("ALREADY_EXISTS");
  const q = quoteFor(ctx, cmd.packageId, cmd.interval);
  if (!q) return reject("PRICE_UNAVAILABLE");
  const at = D(cmd.at);
  const base: CommercialSubscription = {
    tenantId: cmd.tenantId, id: cmd.subscriptionId, status: "ACTIVE", packageId: cmd.packageId, interval: cmd.interval, trialEndsAt: null, currentPeriodStart: null, currentPeriodEnd: null,
    autoRenew: true, cancelAtPeriodEnd: false, cancelledAt: null, pausedAt: null, resumeAt: null, pendingChange: null, version: 1,
  };
  if (ctx.terms.trial.freeMonths > 0) {
    const end = iso(trialEndsAt(at, ctx.terms.trial.freeMonths));
    return { outcome: "APPLIED", state: { ...base, status: "TRIALING", trialEndsAt: end }, events: [{ type: "SUBSCRIPTION_STARTED", at: cmd.at, trialEndsAt: end, packageId: cmd.packageId, interval: cmd.interval }] };
  }
  const end = iso(addBillingInterval(at, cmd.interval));
  return { outcome: "APPLIED", state: { ...base, currentPeriodStart: cmd.at, currentPeriodEnd: end }, events: [
    { type: "SUBSCRIPTION_STARTED", at: cmd.at, packageId: cmd.packageId, interval: cmd.interval },
    { type: "PERIOD_STARTED", at: cmd.at, reason: "START", periodStart: cmd.at, periodEnd: end, quote: q, packageId: cmd.packageId, interval: cmd.interval },
  ] };
}

function resumeInto(s: CommercialSubscription, effective: Date, events: DomainEvent[]): CommercialSubscription {
  const pausedMs = effective.getTime() - D(s.pausedAt!).getTime();
  const shift = (v: string | null) => (v === null ? null : iso(new Date(D(v).getTime() + pausedMs)));
  const next = { ...s, status: "ACTIVE" as const, currentPeriodStart: shift(s.currentPeriodStart), currentPeriodEnd: shift(s.currentPeriodEnd), pausedAt: null, resumeAt: null };
  events.push({ type: "RESUMED", at: iso(effective), pausedMs, periodStart: next.currentPeriodStart ?? undefined, periodEnd: next.currentPeriodEnd ?? undefined });
  return next;
}

function decideTick(s: CommercialSubscription, cmd: Extract<Command, { type: "TICK" }>, ctx: LifecycleContext): Decision {
  const at = D(cmd.at); const events: DomainEvent[] = []; let cur = { ...s };
  if (cur.status === "CANCELLED") return noop(s);
  if (cur.status === "PAUSED") {
    if (at < D(cur.resumeAt!)) return noop(s);
    cur = resumeInto(cur, D(cur.resumeAt!), events);
  }
  if (cur.status === "TRIALING") {
    const end = D(cur.trialEndsAt!);
    if (at < end) return noop(s);
    const q = quoteFor(ctx, cur.packageId, cur.interval);
    if (!q) return reject("PRICE_UNAVAILABLE");
    const periodEnd = iso(addBillingInterval(end, cur.interval));
    cur = { ...cur, status: "ACTIVE", currentPeriodStart: iso(end), currentPeriodEnd: periodEnd };
    events.push({ type: "TRIAL_ENDED", at: iso(end) }, { type: "PERIOD_STARTED", at: iso(end), reason: "FIRST_PAID", periodStart: iso(end), periodEnd, quote: q, packageId: cur.packageId, interval: cur.interval });
  }
  for (let i = 0; cur.status === "ACTIVE" && at >= D(cur.currentPeriodEnd!); i += 1) {
    if (i >= MAX_CATCH_UP_PERIODS) break;
    const end = D(cur.currentPeriodEnd!);
    if (cur.cancelAtPeriodEnd || !cur.autoRenew) {
      cur = { ...cur, status: "CANCELLED", cancelledAt: iso(end), pendingChange: null };
      events.push({ type: "CANCELLED", at: iso(end), reason: cur.cancelAtPeriodEnd ? "CANCEL_AT_PERIOD_END" : "NOT_RENEWED" });
      break;
    }
    if (cur.pendingChange) {
      const { packageId, interval } = cur.pendingChange;
      cur = { ...cur, packageId, interval, pendingChange: null };
      events.push({ type: "PACKAGE_CHANGED", at: iso(end), reason: "SCHEDULED", packageId, interval });
    }
    const q = quoteFor(ctx, cur.packageId, cur.interval);
    if (!q) return reject("PRICE_UNAVAILABLE");
    const periodEnd = iso(addBillingInterval(end, cur.interval));
    cur = { ...cur, currentPeriodStart: iso(end), currentPeriodEnd: periodEnd };
    events.push({ type: "PERIOD_STARTED", at: iso(end), reason: "RENEWAL", periodStart: iso(end), periodEnd, quote: q, packageId: cur.packageId, interval: cur.interval });
  }
  return events.length ? { outcome: "APPLIED", state: cur, events } : noop(s);
}

export function decide(s: CommercialSubscription, cmd: Exclude<Command, { type: "START" }>, ctx: LifecycleContext): Decision {
  if (cmd.type === "TICK") return decideTick(s, cmd, ctx);
  if (s.status === "CANCELLED") return reject("TERMINAL_STATE");
  const at = D(cmd.at);
  switch (cmd.type) {
    case "PAUSE": {
      if (s.status === "TRIALING") return reject("PAUSE_NOT_ALLOWED_IN_TRIAL");
      if (s.status !== "ACTIVE") return reject("INVALID_STATE");
      if (!ctx.terms.pause.allowed) return reject("PAUSE_DISABLED");
      if (at >= D(s.currentPeriodEnd!)) return reject("PERIOD_ENDED_TICK_FIRST");
      const max = new Date(at.getTime() + ctx.terms.pause.maxDays * 86_400_000);
      const resume = cmd.resumeAt ? D(cmd.resumeAt) : max;
      if (resume <= at) return reject("RESUME_NOT_AFTER_PAUSE");
      if (resume > max) return reject("PAUSE_TOO_LONG");
      return { outcome: "APPLIED", state: { ...s, status: "PAUSED", pausedAt: cmd.at, resumeAt: iso(resume) }, events: [{ type: "PAUSED", at: cmd.at, periodEnd: iso(resume), reason: "RESUME_AT" }] };
    }
    case "RESUME": {
      if (s.status !== "PAUSED") return reject("INVALID_STATE");
      const events: DomainEvent[] = []; const effective = new Date(Math.min(at.getTime(), D(s.resumeAt!).getTime()));
      return { outcome: "APPLIED", state: resumeInto(s, effective, events), events };
    }
    case "CANCEL": {
      if (s.status === "TRIALING" || s.status === "PAUSED") return { outcome: "APPLIED", state: { ...s, status: "CANCELLED", cancelledAt: cmd.at, pendingChange: null, pausedAt: null, resumeAt: null }, events: [{ type: "CANCELLED", at: cmd.at, reason: s.status === "TRIALING" ? "CANCELLED_IN_TRIAL" : "CANCELLED_WHILE_PAUSED" }] };
      if (cmd.timing === "IMMEDIATE") {
        if (!ctx.terms.cancel.allowImmediate) return reject("IMMEDIATE_CANCEL_NOT_ALLOWED");
        return { outcome: "APPLIED", state: { ...s, status: "CANCELLED", cancelledAt: cmd.at, pendingChange: null }, events: [{ type: "CANCELLED", at: cmd.at, reason: "IMMEDIATE" }] };
      }
      if (s.cancelAtPeriodEnd) return noop(s);
      return { outcome: "APPLIED", state: { ...s, cancelAtPeriodEnd: true }, events: [{ type: "CANCEL_SCHEDULED", at: cmd.at, periodEnd: s.currentPeriodEnd ?? undefined }] };
    }
    case "UNDO_CANCEL":
      if (s.status !== "ACTIVE" || !s.cancelAtPeriodEnd) return reject("INVALID_STATE");
      return { outcome: "APPLIED", state: { ...s, cancelAtPeriodEnd: false }, events: [{ type: "CANCEL_UNDONE", at: cmd.at }] };
    case "SET_AUTO_RENEW":
      if (s.autoRenew === cmd.value) return noop(s);
      return { outcome: "APPLIED", state: { ...s, autoRenew: cmd.value }, events: [{ type: "AUTO_RENEW_CHANGED", at: cmd.at, reason: cmd.value ? "ON" : "OFF" }] };
    case "CHANGE_PACKAGE": return decideChange(s, cmd, ctx);
  }
}

function decideChange(s: CommercialSubscription, cmd: Extract<Command, { type: "CHANGE_PACKAGE" }>, ctx: LifecycleContext): Decision {
  const same = cmd.packageId === s.packageId && cmd.interval === s.interval;
  if (same) {
    if (!s.pendingChange) return reject("NO_CHANGE");
    return { outcome: "APPLIED", state: { ...s, pendingChange: null }, events: [{ type: "PACKAGE_CHANGE_CANCELLED", at: cmd.at }] };
  }
  const next = quoteFor(ctx, cmd.packageId, cmd.interval); const cur = quoteFor(ctx, s.packageId, s.interval);
  if (!next || !cur) return reject("PRICE_UNAVAILABLE");
  if (s.status === "TRIALING") return { outcome: "APPLIED", state: { ...s, packageId: cmd.packageId, interval: cmd.interval, pendingChange: null }, events: [{ type: "PACKAGE_CHANGED", at: cmd.at, reason: "IN_TRIAL", packageId: cmd.packageId, interval: cmd.interval }] };
  // monthly-equivalent comparison by cross-multiplication (no division): next/months(next) > cur/months(cur)
  const isUpgrade = next.netMinor * monthsOf(s.interval) > cur.netMinor * monthsOf(cmd.interval);
  const timing = cmd.timing ?? (isUpgrade ? ctx.terms.packageChange.upgradeTiming : ctx.terms.packageChange.downgradeTiming);
  if (timing === "IMMEDIATE") {
    if (s.status === "PAUSED") return cmd.timing === "IMMEDIATE" ? reject("IMMEDIATE_NOT_ALLOWED_WHILE_PAUSED") : schedule(s, cmd);
    if (cmd.interval !== s.interval) return reject("INTERVAL_CHANGE_AT_PERIOD_END");
    const proration = prorateChange({ periodStart: D(s.currentPeriodStart!), periodEnd: D(s.currentPeriodEnd!), at: D(cmd.at), currentNetMinor: cur.netMinor, nextNetMinor: next.netMinor });
    return { outcome: "APPLIED", state: { ...s, packageId: cmd.packageId, pendingChange: null }, events: [{ type: "PACKAGE_CHANGED", at: cmd.at, reason: "IMMEDIATE", packageId: cmd.packageId, interval: cmd.interval, proration }] };
  }
  return schedule(s, cmd);
}

function schedule(s: CommercialSubscription, cmd: Extract<Command, { type: "CHANGE_PACKAGE" }>): Decision {
  return { outcome: "APPLIED", state: { ...s, pendingChange: { packageId: cmd.packageId, interval: cmd.interval } }, events: [{ type: "PACKAGE_CHANGE_SCHEDULED", at: cmd.at, packageId: cmd.packageId, interval: cmd.interval, periodEnd: s.currentPeriodEnd ?? undefined }] };
}

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canonical(x)]));
  return v;
}
export const commandFingerprint = (cmd: Command): string => createHash("sha256").update(JSON.stringify(canonical(cmd))).digest("hex");

function validate(cmd: Command): boolean {
  const ok = (s: unknown) => typeof s === "string" && s.trim().length > 0 && s.length <= 200;
  if (!ok(cmd.tenantId) || !ok(cmd.subscriptionId) || !ok(cmd.commandId) || !cmd.actor || !ok(cmd.actor.id)) return false;
  const t = (s: unknown) => typeof s === "string" && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString() === s;
  if (!t(cmd.at)) return false;
  if (cmd.type === "PAUSE" && cmd.resumeAt !== undefined && !t(cmd.resumeAt)) return false;
  return true;
}

export async function executeCommand(store: CommercialSubscriptionStore, ctx: LifecycleContext, cmd: Command): Promise<CommandResult> {
  const refuse = (reason: RejectReason): CommandResult => ({ outcome: "REJECTED", reason, state: null, events: [] });
  if (!validate(cmd)) return refuse("INVALID_COMMAND");
  const fingerprint = commandFingerprint(cmd);
  const prior = await store.getResult(cmd.tenantId, cmd.commandId);
  if (prior) return prior.fingerprint === fingerprint ? { ...prior.result, outcome: "REPLAYED" } : refuse("IDEMPOTENCY_KEY_REUSED");
  if (!ctx.terms.enabled) return refuse("TERMS_DISABLED");
  const current = await store.get(cmd.tenantId, cmd.subscriptionId);
  if (!current && cmd.type !== "START") return refuse("NOT_FOUND");
  const d = cmd.type === "START" ? decideStart(current, cmd, ctx) : decide(current!, cmd, ctx);
  if (d.outcome === "REJECTED") return refuse(d.reason);
  if (d.outcome === "NOOP") return { outcome: "NOOP", state: d.state, events: [] };
  const state: CommercialSubscription = { ...d.state, version: (current?.version ?? 0) + 1 };
  const result: CommandResult = { outcome: "APPLIED", state, events: d.events };
  try {
    await store.commit(cmd.tenantId, {
      subscription: state, expectedVersion: current?.version ?? null, commandId: cmd.commandId, fingerprint, result,
      audit: [{ tenantId: cmd.tenantId, subscriptionId: cmd.subscriptionId, commandId: cmd.commandId, command: cmd.type, actor: cmd.actor, at: cmd.at, from: current?.status ?? null, to: state.status, termsFingerprint: termsFingerprint(ctx.terms), eventTypes: d.events.map((e) => e.type) }],
    });
  } catch (e) {
    if (e instanceof VersionConflict) return refuse("CONCURRENT_UPDATE");
    throw e;
  }
  return result;
}
