import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveCommercialTerms, NEUTRAL_COMMERCIAL_TERMS, termsFingerprint, type CommercialTerms } from "./terms-config";
import { executeCommand, type Command, type LifecycleContext } from "./lifecycle";
import { InMemoryCommercialStore } from "./store";

const TERMS: CommercialTerms = resolveCommercialTerms({
  kiorlyBilling: { commercialTerms: { enabled: true, trial: { freeMonths: 3 }, intervalDiscountPercent: { MONTHLY: 25, ANNUAL: 40 }, pause: { allowed: true, maxDays: 60 }, cancel: { allowImmediate: false }, packageChange: { upgradeTiming: "IMMEDIATE", downgradeTiming: "PERIOD_END" } } },
}).terms;
/** Synthetic catalogue: list prices in minor units (EGP-like, exponent 2). */
const PRICES: Record<string, number> = { "BASIC:MONTHLY": 10000, "BASIC:ANNUAL": 120000, "PLUS:MONTHLY": 20000, "PLUS:ANNUAL": 240000 };
const ctx = (terms: CommercialTerms = TERMS): LifecycleContext => ({ terms, priceOf: (pkg, interval) => PRICES[`${pkg}:${interval}`] ?? null });
const actor = { kind: "USER" as const, id: "u1" }; const system = { kind: "SYSTEM" as const, id: "scheduler" };
let n = 0; const id = () => `cmd-${++n}`;
const T = (iso: string) => iso;
const base = { tenantId: "tenant-a", subscriptionId: "sub-1" };
const start = (store: InMemoryCommercialStore, at = "2026-01-01T00:00:00.000Z", extra: Partial<Command & { type: "START" }> = {}, c = ctx()) =>
  executeCommand(store, c, { ...base, type: "START", commandId: id(), at, actor, packageId: "BASIC", interval: "MONTHLY", ...extra } as Command);
const tick = (store: InMemoryCommercialStore, at: string, tenantId = "tenant-a", c = ctx()) => executeCommand(store, c, { tenantId, subscriptionId: "sub-1", type: "TICK", commandId: id(), at, actor: system });
const cmd = (store: InMemoryCommercialStore, c: Partial<Command> & { type: Command["type"]; at: string }, context = ctx()) => executeCommand(store, context, { ...base, commandId: id(), actor, ...c } as Command);
const get = async (store: InMemoryCommercialStore, tenantId = "tenant-a") => (await store.get(tenantId, "sub-1"))!;

describe("D-Y lifecycle: switch and start", () => {
  it("is off until the terms are enabled: nothing is stored", async () => {
    const store = new InMemoryCommercialStore();
    const r = await start(store, undefined, {}, ctx(NEUTRAL_COMMERCIAL_TERMS));
    assert.equal(r.outcome, "REJECTED"); assert.equal(r.reason, "TERMS_DISABLED"); assert.equal(await store.get("tenant-a", "sub-1"), null);
  });
  it("starts in the free months with no charge event and a calendar-month trial end", async () => {
    const store = new InMemoryCommercialStore(); const r = await start(store, "2026-01-31T09:00:00.000Z");
    assert.equal(r.outcome, "APPLIED"); const s = await get(store);
    assert.equal(s.status, "TRIALING"); assert.equal(s.trialEndsAt, "2026-04-30T09:00:00.000Z"); assert.equal(s.currentPeriodEnd, null);
    assert.deepEqual(r.events.map((e) => e.type), ["SUBSCRIPTION_STARTED"]);
  });
  it("with zero free months it starts ACTIVE and quotes the first period with the monthly discount", async () => {
    const store = new InMemoryCommercialStore(); const noTrial = { ...TERMS, trial: { freeMonths: 0 } };
    const r = await start(store, "2026-01-01T00:00:00.000Z", {}, ctx(noTrial)); const s = await get(store);
    assert.equal(s.status, "ACTIVE"); assert.equal(s.currentPeriodEnd, "2026-02-01T00:00:00.000Z");
    const ev = r.events.find((e) => e.type === "PERIOD_STARTED")!; assert.deepEqual(ev.quote && { l: ev.quote.listMinor, d: ev.quote.discountMinor, n: ev.quote.netMinor }, { l: 10000, d: 2500, n: 7500 });
  });
  it("refuses an unknown package or an unpriced interval", async () => {
    const store = new InMemoryCommercialStore();
    assert.equal((await start(store, undefined, { packageId: "NOPE" })).reason, "PRICE_UNAVAILABLE");
    assert.equal(await store.get("tenant-a", "sub-1"), null);
  });
  it("refuses a second START for the same subscription id", async () => {
    const store = new InMemoryCommercialStore(); await start(store); assert.equal((await start(store)).reason, "ALREADY_EXISTS");
  });
});

describe("D-Y lifecycle: idempotency", () => {
  it("replaying a command id returns the stored result and changes nothing (state, version, audit)", async () => {
    const store = new InMemoryCommercialStore(); const first: Command = { ...base, type: "START", commandId: "k-1", at: "2026-01-01T00:00:00.000Z", actor, packageId: "BASIC", interval: "MONTHLY" };
    const a = await executeCommand(store, ctx(), first); const v = (await get(store)).version; const audit = (await store.audit("tenant-a", "sub-1")).length;
    const b = await executeCommand(store, ctx(), first);
    assert.equal(a.outcome, "APPLIED"); assert.equal(b.outcome, "REPLAYED"); assert.deepEqual(b.state, a.state); assert.deepEqual(b.events, a.events);
    assert.equal((await get(store)).version, v); assert.equal((await store.audit("tenant-a", "sub-1")).length, audit);
  });
  it("the same id with a different payload is refused, not applied", async () => {
    const store = new InMemoryCommercialStore(); await executeCommand(store, ctx(), { ...base, type: "START", commandId: "k-2", at: "2026-01-01T00:00:00.000Z", actor, packageId: "BASIC", interval: "MONTHLY" });
    const r = await executeCommand(store, ctx(), { ...base, type: "START", commandId: "k-2", at: "2026-01-01T00:00:00.000Z", actor, packageId: "PLUS", interval: "MONTHLY" });
    assert.equal(r.outcome, "REJECTED"); assert.equal(r.reason, "IDEMPOTENCY_KEY_REUSED"); assert.equal((await get(store)).packageId, "BASIC");
  });
  it("a double TICK at the same time is a no-op the second time", async () => {
    const store = new InMemoryCommercialStore(); await start(store);
    const a = await tick(store, "2026-04-01T00:00:00.000Z"); const b = await tick(store, "2026-04-01T00:00:00.000Z");
    assert.equal(a.outcome, "APPLIED"); assert.equal(b.outcome, "NOOP"); assert.equal(b.events.length, 0);
  });
  it("a rejected command is not remembered: the same id may succeed once the state allows it", async () => {
    const store = new InMemoryCommercialStore(); await start(store);
    const r1 = await executeCommand(store, ctx(), { ...base, type: "PAUSE", commandId: "p-1", at: "2026-02-01T00:00:00.000Z", actor });
    assert.equal(r1.reason, "PAUSE_NOT_ALLOWED_IN_TRIAL");
    await tick(store, "2026-04-01T00:00:00.000Z");
    const r2 = await executeCommand(store, ctx(), { ...base, type: "PAUSE", commandId: "p-1", at: "2026-04-02T00:00:00.000Z", actor });
    assert.equal(r2.outcome, "APPLIED");
  });
});

describe("D-Y lifecycle: trial end and renewal", () => {
  it("at the end of the free months the first paid period starts, discounted, and not before", async () => {
    const store = new InMemoryCommercialStore(); await start(store);
    assert.equal((await tick(store, "2026-03-31T23:59:59.000Z")).outcome, "NOOP");
    const r = await tick(store, "2026-04-01T00:00:00.000Z"); const s = await get(store);
    assert.equal(s.status, "ACTIVE"); assert.equal(s.currentPeriodStart, "2026-04-01T00:00:00.000Z"); assert.equal(s.currentPeriodEnd, "2026-05-01T00:00:00.000Z");
    assert.deepEqual(r.events.map((e) => e.type), ["TRIAL_ENDED", "PERIOD_STARTED"]); assert.equal(r.events[1]!.quote!.netMinor, 7500);
  });
  it("renews automatically each period with a fresh quote, catching up missed periods in order", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z");
    const r = await tick(store, "2026-07-15T00:00:00.000Z"); const s = await get(store);
    assert.deepEqual(r.events.filter((e) => e.type === "PERIOD_STARTED").map((e) => e.periodStart), ["2026-05-01T00:00:00.000Z", "2026-06-01T00:00:00.000Z", "2026-07-01T00:00:00.000Z"]);
    assert.equal(s.currentPeriodEnd, "2026-08-01T00:00:00.000Z");
  });
  it("auto-renew off ends the subscription at the period end instead of renewing", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z");
    await cmd(store, { type: "SET_AUTO_RENEW", at: "2026-04-10T00:00:00.000Z", value: false });
    const r = await tick(store, "2026-05-01T00:00:00.000Z"); const s = await get(store);
    assert.equal(s.status, "CANCELLED"); assert.equal(r.events.at(-1)!.reason, "NOT_RENEWED"); assert.ok(!r.events.some((e) => e.type === "PERIOD_STARTED"));
  });
  it("a missing price at renewal rejects the tick and changes nothing (a later tick can retry)", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z"); const v = (await get(store)).version;
    const r = await tick(store, "2026-05-02T00:00:00.000Z", "tenant-a", { terms: TERMS, priceOf: () => null });
    assert.equal(r.reason, "PRICE_UNAVAILABLE"); assert.equal((await get(store)).version, v);
  });
});

describe("D-Y lifecycle: pause", () => {
  const active = async () => { const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z"); return store; };
  it("pauses an active subscription and bills nothing while paused", async () => {
    const store = await active(); const r = await cmd(store, { type: "PAUSE", at: "2026-04-10T00:00:00.000Z" });
    assert.equal(r.outcome, "APPLIED"); const s = await get(store); assert.equal(s.status, "PAUSED"); assert.equal(s.resumeAt, "2026-06-09T00:00:00.000Z");
    const t = await tick(store, "2026-05-20T00:00:00.000Z"); assert.equal(t.outcome, "NOOP"); assert.equal((await get(store)).status, "PAUSED");
  });
  it("resuming shifts the period by the paused time (no loss, no double charge) and emits no charge", async () => {
    const store = await active(); await cmd(store, { type: "PAUSE", at: "2026-04-11T00:00:00.000Z" });
    const r = await cmd(store, { type: "RESUME", at: "2026-04-21T00:00:00.000Z" }); const s = await get(store);
    assert.equal(s.status, "ACTIVE"); assert.equal(s.currentPeriodEnd, "2026-05-11T00:00:00.000Z"); assert.equal(s.currentPeriodStart, "2026-04-11T00:00:00.000Z");
    assert.deepEqual(r.events.map((e) => e.type), ["RESUMED"]);
  });
  it("resumes by itself at the agreed date when the scheduler ticks", async () => {
    const store = await active(); await cmd(store, { type: "PAUSE", at: "2026-04-11T00:00:00.000Z", resumeAt: "2026-04-21T00:00:00.000Z" });
    const r = await tick(store, "2026-05-30T00:00:00.000Z"); const s = await get(store);
    assert.equal(s.status, "ACTIVE"); assert.equal(r.events.find((e) => e.type === "RESUMED")!.pausedMs, 10 * 86_400_000);
    assert.deepEqual(r.events.filter((e) => e.type === "PERIOD_STARTED").map((e) => e.periodStart), ["2026-05-11T00:00:00.000Z"]); // the period end moved from 1 May to 11 May
  });
  it("refuses: during the free months, over the maximum, in the past, when not allowed, and when already paused", async () => {
    const trial = new InMemoryCommercialStore(); await start(trial);
    assert.equal((await cmd(trial, { type: "PAUSE", at: "2026-02-01T00:00:00.000Z" })).reason, "PAUSE_NOT_ALLOWED_IN_TRIAL");
    const store = await active();
    assert.equal((await cmd(store, { type: "PAUSE", at: "2026-04-10T00:00:00.000Z", resumeAt: "2026-07-01T00:00:00.000Z" })).reason, "PAUSE_TOO_LONG");
    assert.equal((await cmd(store, { type: "PAUSE", at: "2026-04-10T00:00:00.000Z", resumeAt: "2026-04-09T00:00:00.000Z" })).reason, "RESUME_NOT_AFTER_PAUSE");
    assert.equal((await cmd(store, { type: "PAUSE", at: "2026-04-10T00:00:00.000Z" }, ctx({ ...TERMS, pause: { allowed: false, maxDays: 60 } }))).reason, "PAUSE_DISABLED");
    await cmd(store, { type: "PAUSE", at: "2026-04-10T00:00:00.000Z" });
    assert.equal((await cmd(store, { type: "PAUSE", at: "2026-04-11T00:00:00.000Z" })).reason, "INVALID_STATE");
    assert.equal((await cmd(store, { type: "RESUME", at: "2026-04-12T00:00:00.000Z" })).outcome, "APPLIED");
    assert.equal((await cmd(store, { type: "RESUME", at: "2026-04-13T00:00:00.000Z" })).reason, "INVALID_STATE");
  });
});

describe("D-Y lifecycle: cancel", () => {
  it("cancelling in the free months ends it at once with no charge", async () => {
    const store = new InMemoryCommercialStore(); await start(store);
    const r = await cmd(store, { type: "CANCEL", at: "2026-02-01T00:00:00.000Z", timing: "PERIOD_END" }); const s = await get(store);
    assert.equal(s.status, "CANCELLED"); assert.ok(!r.events.some((e) => e.quote));
  });
  it("cancel at period end keeps access to the end, then stops without renewing; it can be undone before the end", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z");
    await cmd(store, { type: "CANCEL", at: "2026-04-10T00:00:00.000Z", timing: "PERIOD_END" });
    let s = await get(store); assert.equal(s.status, "ACTIVE"); assert.equal(s.cancelAtPeriodEnd, true);
    await cmd(store, { type: "UNDO_CANCEL", at: "2026-04-20T00:00:00.000Z" }); s = await get(store); assert.equal(s.cancelAtPeriodEnd, false);
    await cmd(store, { type: "CANCEL", at: "2026-04-21T00:00:00.000Z", timing: "PERIOD_END" });
    const r = await tick(store, "2026-05-01T00:00:00.000Z"); s = await get(store);
    assert.equal(s.status, "CANCELLED"); assert.equal(s.cancelledAt, "2026-05-01T00:00:00.000Z"); assert.ok(!r.events.some((e) => e.type === "PERIOD_STARTED"));
  });
  it("immediate cancel of a paid period needs the term enabled; there is no refund calculation here", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z");
    assert.equal((await cmd(store, { type: "CANCEL", at: "2026-04-10T00:00:00.000Z", timing: "IMMEDIATE" })).reason, "IMMEDIATE_CANCEL_NOT_ALLOWED");
    const r = await cmd(store, { type: "CANCEL", at: "2026-04-10T00:00:00.000Z", timing: "IMMEDIATE" }, ctx({ ...TERMS, cancel: { allowImmediate: true } }));
    assert.equal(r.outcome, "APPLIED"); assert.equal((await get(store)).status, "CANCELLED"); assert.ok(!JSON.stringify(r.events).includes("refund"));
  });
  it("cancelled is terminal: every further command is refused", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await cmd(store, { type: "CANCEL", at: "2026-02-01T00:00:00.000Z", timing: "PERIOD_END" });
    for (const c of [{ type: "PAUSE" }, { type: "RESUME" }, { type: "UNDO_CANCEL" }, { type: "CHANGE_PACKAGE", packageId: "PLUS", interval: "MONTHLY" }, { type: "SET_AUTO_RENEW", value: true }, { type: "CANCEL", timing: "PERIOD_END" }] as const)
      assert.equal((await cmd(store, { ...c, at: "2026-02-02T00:00:00.000Z" } as never)).reason, "TERMINAL_STATE", c.type);
    assert.equal((await tick(store, "2026-09-01T00:00:00.000Z")).outcome, "NOOP");
  });
});

describe("D-Y lifecycle: package change", () => {
  const active = async () => { const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z"); return store; };
  it("an upgrade applies now, prorates on net amounts, keeps the period and reports the net due", async () => {
    const store = await active();
    const r = await cmd(store, { type: "CHANGE_PACKAGE", at: "2026-04-16T12:00:00.000Z", packageId: "PLUS", interval: "MONTHLY" }); const s = await get(store);
    assert.equal(s.packageId, "PLUS"); assert.equal(s.currentPeriodEnd, "2026-05-01T00:00:00.000Z");
    const ev = r.events.find((e) => e.type === "PACKAGE_CHANGED")!; assert.equal(ev.proration!.creditMinor, 3625); assert.equal(ev.proration!.chargeMinor, 7250);
    assert.equal(ev.proration!.netDueMinor, 3625); // 14.5 of 30 days remain: 7500 x 14.5/30 credited, 15000 x 14.5/30 charged
  });
  it("a downgrade is scheduled for the period end and applied at renewal at the new discounted price", async () => {
    const store = new InMemoryCommercialStore(); await start(store, undefined, { packageId: "PLUS" } as never); await tick(store, "2026-04-01T00:00:00.000Z");
    const r = await cmd(store, { type: "CHANGE_PACKAGE", at: "2026-04-10T00:00:00.000Z", packageId: "BASIC", interval: "MONTHLY" });
    assert.equal(r.events[0]!.type, "PACKAGE_CHANGE_SCHEDULED"); assert.equal((await get(store)).packageId, "PLUS");
    const t = await tick(store, "2026-05-01T00:00:00.000Z"); const s = await get(store);
    assert.equal(s.packageId, "BASIC"); assert.equal(s.pendingChange, null); assert.ok(t.events.some((e) => e.type === "PACKAGE_CHANGED")); assert.equal(t.events.find((e) => e.type === "PERIOD_STARTED")!.quote!.netMinor, 7500);
  });
  it("monthly to annual happens at the period end and then carries the annual discount", async () => {
    const store = await active();
    assert.equal((await cmd(store, { type: "CHANGE_PACKAGE", at: "2026-04-10T00:00:00.000Z", packageId: "BASIC", interval: "ANNUAL", timing: "IMMEDIATE" })).reason, "INTERVAL_CHANGE_AT_PERIOD_END");
    await cmd(store, { type: "CHANGE_PACKAGE", at: "2026-04-10T00:00:00.000Z", packageId: "BASIC", interval: "ANNUAL" });
    const t = await tick(store, "2026-05-01T00:00:00.000Z"); const s = await get(store);
    assert.equal(s.interval, "ANNUAL"); assert.equal(s.currentPeriodEnd, "2027-05-01T00:00:00.000Z");
    const q = t.events.find((e) => e.type === "PERIOD_STARTED")!.quote!; assert.deepEqual([q.listMinor, q.discountMinor, q.netMinor], [120000, 48000, 72000]);
  });
  it("in the free months a change is immediate and free; while paused it can only be scheduled; the same package is refused", async () => {
    const trial = new InMemoryCommercialStore(); await start(trial);
    const r = await cmd(trial, { type: "CHANGE_PACKAGE", at: "2026-02-01T00:00:00.000Z", packageId: "PLUS", interval: "MONTHLY" });
    assert.equal((await get(trial)).packageId, "PLUS"); assert.ok(!r.events.some((e) => e.proration || e.quote));
    const store = await active(); await cmd(store, { type: "PAUSE", at: "2026-04-05T00:00:00.000Z" });
    assert.equal((await cmd(store, { type: "CHANGE_PACKAGE", at: "2026-04-06T00:00:00.000Z", packageId: "PLUS", interval: "MONTHLY", timing: "IMMEDIATE" })).reason, "IMMEDIATE_NOT_ALLOWED_WHILE_PAUSED");
    assert.equal((await cmd(store, { type: "CHANGE_PACKAGE", at: "2026-04-06T00:00:00.000Z", packageId: "PLUS", interval: "MONTHLY" })).events[0]!.type, "PACKAGE_CHANGE_SCHEDULED");
    // choosing the current package again withdraws the scheduled change; with nothing scheduled it is refused
    const withdrawn = await cmd(store, { type: "CHANGE_PACKAGE", at: "2026-04-06T00:00:00.000Z", packageId: "BASIC", interval: "MONTHLY" });
    assert.equal(withdrawn.events[0]!.type, "PACKAGE_CHANGE_CANCELLED"); assert.equal((await get(store)).pendingChange, null);
    assert.equal((await cmd(store, { type: "CHANGE_PACKAGE", at: "2026-04-07T00:00:00.000Z", packageId: "BASIC", interval: "MONTHLY" })).reason, "NO_CHANGE");
  });
});

describe("D-Y lifecycle: tenant isolation, audit and concurrency", () => {
  it("one tenant can never read, change or replay another tenant's subscription", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z");
    const before = JSON.stringify(await get(store));
    const r = await executeCommand(store, ctx(), { tenantId: "tenant-b", subscriptionId: "sub-1", type: "PAUSE", commandId: id(), at: "2026-04-10T00:00:00.000Z", actor });
    assert.equal(r.outcome, "REJECTED"); assert.equal(r.reason, "NOT_FOUND"); assert.equal(JSON.stringify(await get(store)), before);
    assert.equal(await store.get("tenant-b", "sub-1"), null); assert.deepEqual(await store.audit("tenant-b", "sub-1"), []);
  });
  it("command ids are scoped by tenant: the same key in two tenants applies twice, independently", async () => {
    const store = new InMemoryCommercialStore(); const mk = (tenantId: string): Command => ({ tenantId, subscriptionId: "sub-1", type: "START", commandId: "shared-key", at: "2026-01-01T00:00:00.000Z", actor, packageId: "BASIC", interval: "MONTHLY" });
    assert.equal((await executeCommand(store, ctx(), mk("tenant-a"))).outcome, "APPLIED"); assert.equal((await executeCommand(store, ctx(), mk("tenant-b"))).outcome, "APPLIED");
  });
  it("records an append-only audit entry per applied transition with from, to, actor and the terms fingerprint", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z"); await cmd(store, { type: "PAUSE", at: "2026-04-10T00:00:00.000Z" });
    const a = await store.audit("tenant-a", "sub-1");
    assert.deepEqual(a.map((e) => [e.seq, e.command, e.from, e.to]), [[1, "START", null, "TRIALING"], [2, "TICK", "TRIALING", "ACTIVE"], [3, "PAUSE", "ACTIVE", "PAUSED"]]);
    assert.ok(a.every((e) => e.termsFingerprint === termsFingerprint(TERMS) && e.tenantId === "tenant-a" && e.actor.id));
    (a as unknown as { length: number }).length; (a[0] as { command: string }).command = "TAMPERED";
    assert.equal((await store.audit("tenant-a", "sub-1"))[0]!.command, "START");
    const s = await get(store); (s as { status: string }).status = "ACTIVE"; assert.equal((await get(store)).status, "PAUSED");
  });
  it("a concurrent writer is detected (optimistic version) and the loser changes nothing; a retry with the same id then applies", async () => {
    const store = new InMemoryCommercialStore(); await start(store); await tick(store, "2026-04-01T00:00:00.000Z");
    store.beforeCommit = () => { store.beforeCommit = undefined; void store.forceBump("tenant-a", "sub-1"); };
    const c: Command = { ...base, type: "PAUSE", commandId: "race-1", at: "2026-04-10T00:00:00.000Z", actor };
    const lost = await executeCommand(store, ctx(), c); assert.equal(lost.reason, "CONCURRENT_UPDATE"); assert.equal((await get(store)).status, "ACTIVE");
    assert.equal((await executeCommand(store, ctx(), c)).outcome, "APPLIED");
  });
});
