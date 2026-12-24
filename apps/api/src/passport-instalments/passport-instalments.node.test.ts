import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  INSTALMENT_EVENTS, INSTALMENT_STATES, InvalidTransitionError, RoutingError, RealMoneyGuardError, REAL_MONEY_FLAG_KEY,
  applyDueDates, applyEvent, assertChannelSwitchAllowed, buildSchedule, channelForOrigin, planState, resolveCollectionMode, routeFor, transition,
  type InstalmentEvent, type InstalmentState,
} from "./index";
import { getFlagDefinition } from "../feature-flags/feature-flag-keys";

const base = { planId: "plan-1", channel: "STANDALONE", country: "EG", payerRef: "patient-synth-1", sellerRef: "provider-synth-1", currency: "EGP", firstDueDate: "2027-01-31" } as const;

describe("plan channel routing (D-AC Option C)", () => {
  it("standalone origins route to the provider as collector; the marketplace origin routes to channel orchestration", () => {
    for (const o of ["DIRECT_BOOKING", "PROVIDER_SITE", "STANDALONE_PRODUCT"]) assert.equal(channelForOrigin(o), "STANDALONE");
    assert.equal(channelForOrigin("MARKETPLACE_BOOKING"), "MARKETPLACE");
    const s = routeFor("STANDALONE", "EG");
    assert.equal(s.collector, "PROVIDER_VIA_AUTHORISED_PSP");
    assert.equal(s.merchantModel, "STANDALONE");
    assert.equal(s.settlement, "PSP_SETTLES_TO_PROVIDER_ACCOUNT");
    const m = routeFor("MARKETPLACE", "EG");
    assert.equal(m.collector, "MARKETPLACE_CHANNEL_ORCHESTRATION");
    assert.equal(m.merchantModel, "MARKETPLACE");
    for (const r of [s, m]) {
      assert.equal(r.recordOwner, "PASSPORT_PATIENT_PLAN_RECORDS");
      assert.equal(r.orchestrator, "KIORLY_PAY");
      assert.equal(r.legalStatus, "UNVERIFIED");
      assert.deepEqual([r.kiorlyHoldsFunds, r.kiorlyAdvancesFunds, r.kiorlyExtendsCredit], [false, false, false]);
      assert.ok(r.unverifiedLegalItems.length >= 5);
    }
  });
  it("Egypt carries its own open legal items; an unreviewed country says so instead of inheriting Egypt's", () => {
    assert.ok(routeFor("STANDALONE", "EG").unverifiedLegalItems.some((x) => x.includes("Central Bank of Egypt")));
    assert.ok(routeFor("STANDALONE", "FR").unverifiedLegalItems.some((x) => x.includes("country not reviewed")));
  });
  it("unknown origin or channel fails closed; it never defaults to the marketplace", () => {
    assert.throws(() => channelForOrigin("SOMETHING"), RoutingError);
    assert.throws(() => routeFor("KIORLY_ADVANCE", "EG"), RoutingError);
  });
  it("channel switch only while nothing is in flight or collected", () => {
    assertChannelSwitchAllowed("STANDALONE", "MARKETPLACE", ["SCHEDULED", "DUE", "FAILED"]);
    for (const s of ["COLLECTION_PENDING", "COLLECTION_UNKNOWN", "COLLECTED"]) assert.throws(() => assertChannelSwitchAllowed("STANDALONE", "MARKETPLACE", ["DUE", s]), RoutingError);
  });
});

describe("instalment schedule", () => {
  it("adds up to the total exactly for every total and count: no interest, no fee, no float", () => {
    for (let count = 1; count <= 24; count++) for (const total of [count, count + 1, 100_000, 99_999, 1_234_567]) {
      if (total < count) continue;
      const p = buildSchedule({ ...base, totalMinor: total, count });
      assert.equal(p.instalments.reduce((a, x) => a + x.amountMinor, 0), total);
      assert.ok(p.instalments.every((x) => Number.isInteger(x.amountMinor) && x.amountMinor >= 1));
      const amounts = p.instalments.map((x) => x.amountMinor);
      assert.ok(Math.max(...amounts) - Math.min(...amounts) <= 1);
    }
  });
  it("rejects non-integers, non-positive totals, too many instalments and bad dates", () => {
    for (const bad of [{ totalMinor: 10.5, count: 2 }, { totalMinor: 0, count: 1 }, { totalMinor: -5, count: 1 }, { totalMinor: 1000, count: 25 }, { totalMinor: 1000, count: 0 }, { totalMinor: 2, count: 3 }, { totalMinor: 1000, count: 2, firstDueDate: "31/01/2027" }])
      assert.throws(() => buildSchedule({ ...base, ...({ totalMinor: 1000, count: 2 } as Record<string, unknown>), ...bad } as Parameters<typeof buildSchedule>[0]), RangeError, JSON.stringify(bad));
  });
  it("monthly dates clamp to month end and keep the year roll", () => {
    const p = buildSchedule({ ...base, totalMinor: 400, count: 4, firstDueDate: "2027-11-30" });
    assert.deepEqual(p.instalments.map((x) => x.dueDate), ["2027-11-30", "2027-12-30", "2028-01-30", "2028-02-29"]);
    const q = buildSchedule({ ...base, totalMinor: 300, count: 3, firstDueDate: "2027-01-31" });
    assert.deepEqual(q.instalments.map((x) => x.dueDate), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
  it("date advance moves SCHEDULED to DUE and late instalments to OVERDUE with no amount change", () => {
    const p = buildSchedule({ ...base, totalMinor: 300, count: 3 });
    const a = applyDueDates(p, "2027-03-01");
    assert.deepEqual(a.instalments.map((x) => x.state), ["OVERDUE", "DUE", "SCHEDULED"]);
    assert.deepEqual(a.instalments.map((x) => x.amountMinor), p.instalments.map((x) => x.amountMinor));
  });
});

describe("instalment state machine", () => {
  const allowed: [InstalmentState, InstalmentEvent, InstalmentState][] = [
    ["SCHEDULED", "BECOME_DUE", "DUE"], ["DUE", "BECOME_OVERDUE", "OVERDUE"], ["DUE", "COLLECTION_STARTED", "COLLECTION_PENDING"], ["OVERDUE", "COLLECTION_STARTED", "COLLECTION_PENDING"],
    ["COLLECTION_PENDING", "PAYMENT_CONFIRMED", "COLLECTED"], ["COLLECTION_PENDING", "PAYMENT_FAILED", "FAILED"], ["COLLECTION_PENDING", "STATUS_UNKNOWN", "COLLECTION_UNKNOWN"],
    ["COLLECTION_UNKNOWN", "PAYMENT_CONFIRMED", "COLLECTED"], ["COLLECTION_UNKNOWN", "PAYMENT_FAILED", "FAILED"], ["FAILED", "RETRY", "DUE"], ["FAILED", "BECOME_OVERDUE", "OVERDUE"],
    ["SCHEDULED", "CANCEL", "CANCELLED"], ["DUE", "CANCEL", "CANCELLED"], ["OVERDUE", "CANCEL", "CANCELLED"], ["FAILED", "CANCEL", "CANCELLED"],
    ["SCHEDULED", "WAIVE", "WAIVED"], ["DUE", "WAIVE", "WAIVED"], ["OVERDUE", "WAIVE", "WAIVED"], ["FAILED", "WAIVE", "WAIVED"],
  ];
  it("exactly the listed transitions exist, every other state and event pair is refused", () => {
    for (const s of INSTALMENT_STATES) for (const e of INSTALMENT_EVENTS) {
      const want = allowed.find((a) => a[0] === s && a[1] === e);
      if (want) assert.equal(transition(s, e), want[2]);
      else assert.throws(() => transition(s, e), InvalidTransitionError, `${s} ${e}`);
    }
  });
  it("COLLECTED is reachable only through a confirmed payment from a collection in progress", () => {
    const into = allowed.filter((a) => a[2] === "COLLECTED");
    assert.deepEqual(into.map((a) => `${a[0]}:${a[1]}`).sort(), ["COLLECTION_PENDING:PAYMENT_CONFIRMED", "COLLECTION_UNKNOWN:PAYMENT_CONFIRMED"]);
    for (const s of ["SCHEDULED", "DUE", "OVERDUE", "FAILED"] as const) assert.throws(() => transition(s, "PAYMENT_CONFIRMED"));
  });
  it("final states have no exit, and plan state follows the instalments", () => {
    for (const s of ["COLLECTED", "CANCELLED", "WAIVED"] as const) for (const e of INSTALMENT_EVENTS) assert.throws(() => transition(s, e));
    let p = buildSchedule({ ...base, totalMinor: 200, count: 2 });
    assert.equal(planState(p), "ACTIVE");
    p = applyEvent(applyEvent(p, 1, "CANCEL"), 2, "CANCEL");
    assert.equal(planState(p), "CANCELLED");
  });
});

describe("real-money mode guard", () => {
  it("the flag it relies on is a registered launch-locked key", () => {
    const d = getFlagDefinition(REAL_MONEY_FLAG_KEY);
    assert.ok(d && d.launchLocked && d.class === "Launch-locked");
  });
  it("synthetic mode is allowed with a synthetic adapter and never needs a flag", () => {
    assert.equal(resolveCollectionMode("SYNTHETIC", "SYNTHETIC", () => false), "SYNTHETIC");
  });
  it("real mode is refused while the launch-locked flag is off, and refused on any adapter mismatch", () => {
    assert.throws(() => resolveCollectionMode("REAL", "REAL", () => false), (e: unknown) => e instanceof RealMoneyGuardError && e.code === "REAL_MONEY_NOT_ENABLED");
    assert.throws(() => resolveCollectionMode("REAL", "SYNTHETIC", () => true), (e: unknown) => e instanceof RealMoneyGuardError && e.code === "ADAPTER_MODE_MISMATCH");
    assert.throws(() => resolveCollectionMode("SYNTHETIC", "REAL", () => true), RealMoneyGuardError);
  });
  it("real mode needs exactly that key on: any other key being on is not enough", () => {
    assert.throws(() => resolveCollectionMode("REAL", "REAL", (k) => k !== REAL_MONEY_FLAG_KEY), RealMoneyGuardError);
    assert.equal(resolveCollectionMode("REAL", "REAL", (k) => k === REAL_MONEY_FLAG_KEY), "REAL");
  });
});
