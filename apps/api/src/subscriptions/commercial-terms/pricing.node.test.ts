import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatMinor, mulDivRoundHalfUp, parseDecimalToMinor } from "./money";
import { NEUTRAL_COMMERCIAL_TERMS, resolveCommercialTerms, termsFingerprint } from "./terms-config";
import { addMonthsClamped, annualListFromMonthly, prorateChange, quotePeriod, trialEndsAt } from "./pricing";

/** Founder-approved DIRECTION (D-Y), used as a synthetic fixture only: nothing in the code holds these numbers. */
const FIXTURE = {
  kiorlyBilling: {
    commercialTerms: {
      enabled: true,
      trial: { freeMonths: 3 },
      intervalDiscountPercent: { MONTHLY: 25, ANNUAL: 40 },
      pause: { allowed: true, maxDays: 60 },
      cancel: { allowImmediate: false },
      packageChange: { upgradeTiming: "IMMEDIATE", downgradeTiming: "PERIOD_END" },
    },
  },
};
const terms = () => resolveCommercialTerms(FIXTURE).terms;

describe("D-Y money helpers (integer minor units, no floats)", () => {
  it("parses strict decimals and refuses anything else", () => {
    assert.equal(parseDecimalToMinor("699"), 69900);
    assert.equal(parseDecimalToMinor("699.5"), 69950);
    assert.equal(parseDecimalToMinor("0.05"), 5);
    for (const bad of ["", "1,5", "1.234", "-1", "1e3", " 1", "abc", ".5", "1."]) assert.throws(() => parseDecimalToMinor(bad), /decimal/i, bad);
    assert.equal(parseDecimalToMinor("12.345", 3), 12345);
  });
  it("formats minor units back without drift", () => {
    assert.equal(formatMinor(52425), "524.25");
    assert.equal(formatMinor(5), "0.05");
    assert.equal(formatMinor(0), "0.00");
    assert.equal(formatMinor(12345, 3), "12.345");
  });
  it("rounds half up on non-negative values, exactly (BigInt, no overflow)", () => {
    assert.equal(mulDivRoundHalfUp(2n, 2500n, 10000n), 1n); // 0.5 -> 1
    assert.equal(mulDivRoundHalfUp(1n, 2500n, 10000n), 0n); // 0.25 -> 0
    assert.equal(mulDivRoundHalfUp(3n, 2500n, 10000n), 1n); // 0.75 -> 1
    assert.equal(mulDivRoundHalfUp(9_000_000_000_000n, 2_678_400_000n, 2_678_400_000n), 9_000_000_000_000n);
    assert.throws(() => mulDivRoundHalfUp(-1n, 1n, 1n));
    assert.throws(() => mulDivRoundHalfUp(1n, 1n, 0n));
  });
});

describe("D-Y commercial terms config (neutral until configured, fail closed)", () => {
  it("has no term of its own: absent config is disabled with no trial, no discount, no pause", () => {
    const r = resolveCommercialTerms({});
    assert.deepEqual(r.terms, NEUTRAL_COMMERCIAL_TERMS);
    assert.equal(r.terms.enabled, false); assert.equal(r.terms.trial.freeMonths, 0);
    assert.deepEqual(r.terms.intervalDiscountPercent, { MONTHLY: 0, ANNUAL: 0 }); assert.equal(r.terms.pause.allowed, false);
    assert.deepEqual(r.issues, []); assert.equal(r.source, "DEFAULT");
  });
  it("reads the terms from the market pack path kiorlyBilling.commercialTerms", () => {
    const r = resolveCommercialTerms(FIXTURE);
    assert.equal(r.source, "MARKET_PACK"); assert.equal(r.terms.enabled, true); assert.equal(r.terms.trial.freeMonths, 3);
    assert.deepEqual(r.terms.intervalDiscountPercent, { MONTHLY: 25, ANNUAL: 40 });
  });
  it("an invalid block falls back to the neutral terms and says why (never a half-applied discount)", () => {
    const bad = { kiorlyBilling: { commercialTerms: { enabled: true, trial: { freeMonths: 3 }, intervalDiscountPercent: { MONTHLY: 125, ANNUAL: 40 }, pause: { allowed: true, maxDays: 60 }, cancel: { allowImmediate: false }, packageChange: { upgradeTiming: "IMMEDIATE", downgradeTiming: "PERIOD_END" } } } };
    const r = resolveCommercialTerms(bad);
    assert.deepEqual(r.terms, NEUTRAL_COMMERCIAL_TERMS); assert.equal(r.source, "INVALID_FALLBACK"); assert.ok(r.issues.length > 0);
  });
  it("refuses more than two decimals in a percentage and unknown keys (typos)", () => {
    const mk = (patch: object) => ({ kiorlyBilling: { commercialTerms: { ...FIXTURE.kiorlyBilling.commercialTerms, ...patch } } });
    assert.equal(resolveCommercialTerms(mk({ intervalDiscountPercent: { MONTHLY: 12.345, ANNUAL: 40 } })).source, "INVALID_FALLBACK");
    assert.equal(resolveCommercialTerms(mk({ intervalDiscountPercent: { MONTHLY: 12.5, ANNUAL: 40 } })).source, "MARKET_PACK");
    assert.equal(resolveCommercialTerms(mk({ triall: { freeMonths: 3 } })).source, "INVALID_FALLBACK");
  });
  it("fingerprint is stable under key order and changes with any term", () => {
    const a = terms(); const reordered = JSON.parse(JSON.stringify({ packageChange: a.packageChange, cancel: a.cancel, pause: a.pause, intervalDiscountPercent: a.intervalDiscountPercent, trial: a.trial, enabled: a.enabled }));
    assert.equal(termsFingerprint(a), termsFingerprint(reordered));
    assert.notEqual(termsFingerprint(a), termsFingerprint({ ...a, trial: { freeMonths: 2 } }));
  });
});

describe("D-Y interval discount (exact arithmetic, documented rounding)", () => {
  it("monthly -25%: list 699.00 -> discount 174.75, net 524.25", () => {
    const q = quotePeriod({ terms: terms(), interval: "MONTHLY", listMinor: 69900 });
    assert.deepEqual(q, { interval: "MONTHLY", listMinor: 69900, discountBps: 2500, discountMinor: 17475, netMinor: 52425, applied: true });
  });
  it("annual -40% on the annual list (12 x the monthly list unless an annual price is set)", () => {
    const list = annualListFromMonthly(69900); assert.equal(list, 838800);
    const q = quotePeriod({ terms: terms(), interval: "ANNUAL", listMinor: list });
    assert.equal(q.discountMinor, 335520); assert.equal(q.netMinor, 503280); assert.equal(formatMinor(q.netMinor), "5032.80");
  });
  it("rounds the DISCOUNT half up once per period and net = list - discount, so the parts always add to the list", () => {
    const t = terms();
    for (let list = 0; list <= 5000; list += 1) {
      const q = quotePeriod({ terms: t, interval: "MONTHLY", listMinor: list });
      assert.equal(q.discountMinor + q.netMinor, list, `list ${list}`);
      assert.ok(q.discountMinor >= 0 && q.netMinor >= 0);
      const exact = (list * 2500) / 10000; assert.ok(Math.abs(q.discountMinor - exact) <= 0.5 + 1e-9, `list ${list}`);
    }
    assert.equal(quotePeriod({ terms: t, interval: "MONTHLY", listMinor: 2 }).discountMinor, 1); // 0.5 rounds up
    assert.equal(quotePeriod({ terms: t, interval: "MONTHLY", listMinor: 1 }).discountMinor, 0); // 0.25 rounds down
  });
  it("no discount when the terms are disabled or the percentage is zero (the list is the net)", () => {
    const off = quotePeriod({ terms: NEUTRAL_COMMERCIAL_TERMS, interval: "ANNUAL", listMinor: 838800 });
    assert.deepEqual(off, { interval: "ANNUAL", listMinor: 838800, discountBps: 0, discountMinor: 0, netMinor: 838800, applied: false });
  });
  it("refuses a negative, fractional or unsafe list amount", () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => quotePeriod({ terms: terms(), interval: "MONTHLY", listMinor: bad }), /minor/i);
  });
});

describe("D-Y first months free (calendar months, UTC, end-of-month clamped)", () => {
  const iso = (d: Date) => d.toISOString();
  it("adds calendar months and clamps the day to the last day of the target month", () => {
    assert.equal(iso(addMonthsClamped(new Date("2026-01-31T10:30:00.000Z"), 3)), "2026-04-30T10:30:00.000Z");
    assert.equal(iso(addMonthsClamped(new Date("2026-11-30T00:00:00.000Z"), 3)), "2027-02-28T00:00:00.000Z");
    assert.equal(iso(addMonthsClamped(new Date("2027-11-30T00:00:00.000Z"), 3)), "2028-02-29T00:00:00.000Z");
    assert.equal(iso(addMonthsClamped(new Date("2026-12-31T23:59:59.000Z"), 3)), "2027-03-31T23:59:59.000Z");
    assert.equal(iso(addMonthsClamped(new Date("2026-05-15T00:00:00.000Z"), 12)), "2027-05-15T00:00:00.000Z");
  });
  it("three months is calendar months, not 90 days (they differ by month length)", () => {
    const span = (from: string) => { const a = new Date(from); return (trialEndsAt(a, 3).getTime() - a.getTime()) / 86_400_000; };
    assert.equal(span("2026-01-01T00:00:00.000Z"), 90); assert.equal(span("2026-02-01T00:00:00.000Z"), 89); assert.equal(span("2026-07-01T00:00:00.000Z"), 92);
  });
  it("zero free months means no trial (end = start)", () => { const s = new Date("2026-03-01T00:00:00.000Z"); assert.equal(trialEndsAt(s, 0).getTime(), s.getTime()); });
  it("refuses a negative or fractional month count", () => { for (const m of [-1, 1.5]) assert.throws(() => addMonthsClamped(new Date(), m), /months/i); });
});

describe("D-Y package change proration (exact, on net amounts)", () => {
  const start = new Date("2026-01-01T00:00:00.000Z"); const end = new Date("2026-02-01T00:00:00.000Z"); const mid = new Date("2026-01-16T12:00:00.000Z");
  it("charges the new net for the remaining half and credits the old net for it", () => {
    const p = prorateChange({ periodStart: start, periodEnd: end, at: mid, currentNetMinor: 7500, nextNetMinor: 15000 });
    assert.deepEqual(p, { creditMinor: 3750, chargeMinor: 7500, netDueMinor: 3750, remainingMs: 15.5 * 86_400_000, periodMs: 31 * 86_400_000 });
  });
  it("a downgrade gives a negative net due (a credit), never a hidden refund", () => {
    const p = prorateChange({ periodStart: start, periodEnd: end, at: mid, currentNetMinor: 15000, nextNetMinor: 7500 });
    assert.equal(p.netDueMinor, -3750);
  });
  it("outside the period nothing remains (at or after the end) and the whole period remains (at or before the start)", () => {
    assert.equal(prorateChange({ periodStart: start, periodEnd: end, at: end, currentNetMinor: 7500, nextNetMinor: 15000 }).netDueMinor, 0);
    assert.equal(prorateChange({ periodStart: start, periodEnd: end, at: start, currentNetMinor: 7500, nextNetMinor: 15000 }).netDueMinor, 7500);
  });
  it("rounds each side half up once", () => {
    const p = prorateChange({ periodStart: start, periodEnd: new Date("2026-01-04T00:00:00.000Z"), at: new Date("2026-01-02T00:00:00.000Z"), currentNetMinor: 100, nextNetMinor: 101 });
    assert.equal(p.creditMinor, 67); assert.equal(p.chargeMinor, 67); // 66.67 and 67.33
  });
});
