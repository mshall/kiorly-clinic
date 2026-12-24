import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { INSTALMENT_EVENTS, INSTALMENT_STATES, InMemoryCollectionRepo, SyntheticMockPsp, applyDueDates, buildSchedule, collectInstalment, reconcile, routeFor, transition } from "./index";

/**
 * D-AC prohibition guard: Kiorly never advances funds, extends credit or takes custody of customer funds.
 * Static part: the production source of this module cannot express those things. Behavioural part: the running code cannot do them.
 */
const dir = __dirname;
const sources = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")).map((f) => ({ f, text: readFileSync(join(dir, f), "utf8") }));

/** Remove comments so the wording of a rule never trips the guard; string literals stay in (a state name is a string). */
const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

/** The three explicit-false route fields are the only places these words may appear. */
const ALLOWED_FIELDS = /\bkiorly(HoldsFunds|AdvancesFunds|ExtendsCredit)\b/g;
const FORBIDDEN = /(advance|lend|loan|credit|custod|escrow|payout|disburs|interest|surcharge|lateFee|financeCharge|withhold|holdFunds|transferFunds|moveFunds|settleToKiorly)|\b(apr|float)\b/i;

describe("no funds advance, no credit, no custody (static guard)", () => {
  it("module source files exist and are scanned", () => assert.ok(sources.length >= 6));
  it("no production source mentions advancing, lending, credit, custody, escrow, payout, interest or surcharge", () => {
    for (const s of sources) {
      const stripped = code(s.text).replace(ALLOWED_FIELDS, "");
      const m = FORBIDDEN.exec(stripped);
      assert.equal(m, null, `${s.f}: forbidden term "${m?.[0]}"`);
    }
  });
  it("the three route fields are literal false types, and every route value is false", () => {
    const src = sources.find((s) => s.f === "channel-routing.core.ts")!.text;
    for (const f of ["kiorlyHoldsFunds", "kiorlyAdvancesFunds", "kiorlyExtendsCredit"]) {
      assert.match(src, new RegExp(`${f}: false;`), `${f} type`);
      assert.match(src, new RegExp(`${f}: false,`), `${f} value`);
    }
    for (const ch of ["STANDALONE", "MARKETPLACE"]) for (const c of ["EG", "SA", "AE", "FR"]) {
      const r = routeFor(ch, c);
      assert.deepEqual([r.kiorlyHoldsFunds, r.kiorlyAdvancesFunds, r.kiorlyExtendsCredit], [false, false, false]);
    }
  });
  it("the Pay port exposes exactly two methods: create or replay a link, read a status", () => {
    const src = code(sources.find((s) => s.f === "pay-port.ts")!.text);
    const iface = /export interface PayPort \{([\s\S]*?)\n\}/.exec(src)![1]!;
    const methods = [...iface.matchAll(/^\s*(\w+)\(/gm)].map((m) => m[1]);
    assert.deepEqual(methods, ["createPaymentLink", "getStatus"]);
  });
  it("the module has no network, file, process or database access and imports only itself, node:crypto and the flag registry", () => {
    for (const s of sources) {
      for (const m of code(s.text).matchAll(/from\s+"([^"]+)"/g)) {
        const spec = m[1]!;
        assert.ok(spec.startsWith("./") || spec === "node:crypto" || spec === "../feature-flags/feature-flag-keys", `${s.f} imports ${spec}`);
      }
      assert.doesNotMatch(code(s.text), /\b(fetch|XMLHttpRequest|require\(|child_process|process\.env|PrismaService|axios)\b/, s.f);
    }
  });
  it("real-money mode is selectable only through the guard, which names a registered launch-locked flag", () => {
    const collection = code(sources.find((s) => s.f === "collection.core.ts")!.text);
    assert.match(collection, /resolveCollectionMode\(/);
    assert.match(code(sources.find((s) => s.f === "real-money-guard.core.ts")!.text), /launchLocked/);
  });
});

describe("no funds advance, no credit, no custody (behavioural guard)", () => {
  it("no state or event in the machine means advanced, funded, lent or held", () => {
    for (const n of [...INSTALMENT_STATES, ...INSTALMENT_EVENTS]) assert.doesNotMatch(n, /ADVANC|FUND|LOAN|LEND|CREDIT|CUSTOD|HELD|ESCROW|PAYOUT/);
  });
  it("COLLECTED is never reached by a date or by the schedule: only by a confirmed payment fact", () => {
    const p = buildSchedule({ planId: "g1", channel: "STANDALONE", country: "EG", payerRef: "p", sellerRef: "s", totalMinor: 9_999, currency: "EGP", count: 4, firstDueDate: "2027-01-01" });
    const later = applyDueDates(p, "2099-01-01", 0);
    assert.ok(later.instalments.every((i) => i.state !== "COLLECTED"));
    for (const from of INSTALMENT_STATES) for (const e of INSTALMENT_EVENTS) {
      let to: string | null = null;
      try { to = transition(from, e); } catch { /* refused */ }
      if (to === "COLLECTED") assert.equal(e, "PAYMENT_CONFIRMED");
    }
  });
  it("a full run only ever calls createPaymentLink and getStatus on Pay, and the owner captures exactly the patient's instalments", async () => {
    const pay = new SyntheticMockPsp();
    const repo = new InMemoryCollectionRepo();
    const deps = { repo, pay, resolveMerchant: () => "loadtest-guard-merchant", isFlagOn: () => false };
    let plan = applyDueDates(buildSchedule({ planId: "g2", channel: "MARKETPLACE", country: "EG", payerRef: "p", sellerRef: "s", totalMinor: 5_000, currency: "EGP", count: 2, firstDueDate: "2027-01-01" }), "2027-01-02");
    // Due but unpaid: the provider is not paid, nothing is captured, no money moves ahead of the patient.
    assert.equal(pay.capturedMinor(), 0);
    const r = await collectInstalment(plan, 1, deps);
    assert.equal(pay.capturedMinor(), 0, "creating a link moves no money");
    pay.simulateCapture(r.record.payId!);
    const rec = await reconcile(new Map([["g2", r.plan]]), repo, pay);
    plan = rec.plans.get("g2")!;
    assert.equal(pay.capturedMinor(), plan.instalments[0]!.amountMinor);
    assert.equal(plan.instalments[1]!.state, "SCHEDULED");
    assert.deepEqual([...new Set(pay.calls)].sort(), ["createPaymentLink", "getStatus"]);
  });
  it("the real-money path is closed: a real adapter is refused while the launch-locked flag is off", async () => {
    const real = { mode: "REAL" as const, createPaymentLink: async () => { throw new Error("must not be called"); }, getStatus: async () => { throw new Error("must not be called"); } };
    const plan = applyDueDates(buildSchedule({ planId: "g3", channel: "STANDALONE", country: "EG", payerRef: "p", sellerRef: "s", totalMinor: 100, currency: "EGP", count: 1, firstDueDate: "2027-01-01" }), "2027-01-02");
    await assert.rejects(() => collectInstalment(plan, 1, { repo: new InMemoryCollectionRepo(), pay: real, resolveMerchant: () => "loadtest-x", isFlagOn: () => false, requestedMode: "REAL" }), /real-money mode needs/);
    await assert.rejects(() => collectInstalment(plan, 1, { repo: new InMemoryCollectionRepo(), pay: real, resolveMerchant: () => "loadtest-x", isFlagOn: () => false }), /requested SYNTHETIC but adapter is REAL/);
  });
});
