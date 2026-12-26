import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCriticalKey } from "../../lib/i18n-critical";
import {
  NOT_INTEGRATED_CODE, PROVIDER_VIEWS_FLAG_KEY, balanceCardsForCurrency, buildProviderIdempotencyKey,
  formatMinorDisplay, payoutNetConsistent, providerHoldView, providerLegalGateForCountry, providerViewsFlagOn,
  runAppealAttempt, runDisputeAttempt, runDownloadAttempt, validateReasonedDraft,
  DISPUTE_REASON_CODES, type PayRecoveryApi,
} from "./pay-recovery-model";
import { createFixturePayRecoveryApi, createNotIntegratedPayRecoveryApi, SYNTHETIC_PROVIDER_SNAPSHOT } from "./pay-recovery-api-fixtures";
import en from "./pay-recovery-strings.en.json";
import ar from "./pay-recovery-strings.ar.json";
import fr from "./pay-recovery-strings.fr.json";
import es from "./pay-recovery-strings.es.json";

const draft = { providerRef: "prov-1", country: "EG", subjectRef: "pay-out-123", reasonCode: "DUPLICATE_DEDUCTION" };

function spyApi(result: { ok: boolean; code: string }) {
  const calls: unknown[] = [];
  const api: PayRecoveryApi = {
    getProviderSnapshot: async () => SYNTHETIC_PROVIDER_SNAPSHOT,
    downloadStatement: async (i) => { calls.push(i); return result; },
    submitDispute: async (i) => { calls.push(i); return result; },
    submitAppeal: async (i) => { calls.push(i); return result; },
  };
  return { api, calls };
}

describe("PAY-UI-U12 provider model and typed PayRecoveryApi ports", () => {
  it("flag semantics pay.provider_balance_views_v1 default ON and only explicit false OFF", () => {
    assert.equal(PROVIDER_VIEWS_FLAG_KEY, "pay.provider_balance_views_v1");
    assert.equal(providerViewsFlagOn(undefined), true);
    assert.equal(providerViewsFlagOn(null), true);
    assert.equal(providerViewsFlagOn(true), true);
    assert.equal(providerViewsFlagOn(false), false);
  });

  it("fixture and not-integrated adapters never fake success on writes or downloads", async () => {
    const fx = createFixturePayRecoveryApi();
    const snap = await fx.getProviderSnapshot("anything");
    assert.equal(snap.integration, "FIXTURE_PREVIEW");
    for (const r of [
      await fx.submitDispute({ ...draft, idempotencyKey: "k1" }),
      await fx.submitAppeal({ ...draft, idempotencyKey: "k2" }),
      await fx.downloadStatement({ statementId: "s1", idempotencyKey: "k3" }),
    ]) {
      assert.equal(r.ok, false);
      assert.equal(r.code, NOT_INTEGRATED_CODE);
    }
    const ni = createNotIntegratedPayRecoveryApi();
    const esnap = await ni.getProviderSnapshot("p");
    assert.equal(esnap.integration, "NOT_INTEGRATED");
    assert.equal(esnap.balances.length, 0);
    assert.equal((await ni.submitDispute({ ...draft, idempotencyKey: "k" })).code, "NOT_INTEGRATED");
  });

  it("invalid subject reference or reason returns field error WITHOUT calling the api port", async () => {
    for (const bad of [{ ...draft, subjectRef: "ab" }, { ...draft, subjectRef: "12345" }, { ...draft, subjectRef: "bad ref" }, { ...draft, reasonCode: "NOT_A_REASON" }]) {
      const s = spyApi({ ok: false, code: "SHOULD_NOT_BE_CALLED" });
      const r = await runDisputeAttempt(s.api, bad);
      assert.equal(r.state, "validation");
      assert.equal(s.calls.length, 0);
    }
    const s = spyApi({ ok: false, code: "X" });
    const ra = await runAppealAttempt(s.api, { ...draft, reasonCode: "HOLD_REVIEW" });
    assert.equal(ra.state, "done"); // HOLD_REVIEW is valid appeal reason
    assert.equal(s.calls.length, 1);
    const badAppeal = await runAppealAttempt(s.api, { ...draft, reasonCode: "INVALID_REASON" });
    assert.equal(badAppeal.state, "validation");
    assert.equal(s.calls.length, 1, "invalid appeal reason did not add a second api call");
  });

  it("valid actions call adapter once with deterministic idempotency key and pass through typed NOT_INTEGRATED", async () => {
    const s = spyApi({ ok: false, code: NOT_INTEGRATED_CODE });
    const r = await runDisputeAttempt(s.api, draft);
    assert.deepEqual(r, { state: "done", ok: false, code: "NOT_INTEGRATED" });
    assert.equal(s.calls.length, 1);
    const sent = s.calls[0] as { idempotencyKey: string };
    assert.equal(sent.idempotencyKey, buildProviderIdempotencyKey({ providerRef: "prov-1", action: "dispute", subjectRef: "pay-out-123" }));
    assert.throws(() => buildProviderIdempotencyKey({ providerRef: "", action: "x", subjectRef: "y" }));

    const okS = spyApi({ ok: true, code: "CASE-1" });
    const okR = await runAppealAttempt(okS.api, { ...draft, reasonCode: "TIMING_REVIEW" });
    assert.deepEqual(okR, { state: "done", ok: true, code: "CASE-1" });
    const dl = await runDownloadAttempt(s.api, { statementId: "st-1", providerRef: "prov-1" });
    assert.deepEqual(dl, { state: "done", ok: false, code: "NOT_INTEGRATED" });
  });

  it("legal gate never falls back to another country's ACTIVE gate", () => {
    const saActive = { country: "SA", state: "ACTIVE" as const, missingKeys: [] as readonly string[] };
    const egView = providerLegalGateForCountry(saActive, "EG");
    assert.equal(egView.state, "INACTIVE_UNVALIDATED");
    assert.equal(egView.country, "EG");
    assert.deepEqual(egView.missingKeys, ["EG.countryOverlay"]);
    assert.equal(providerLegalGateForCountry(saActive, "SA").state, "ACTIVE");
    assert.equal(providerLegalGateForCountry({ country: "EG", state: "INACTIVE_UNVALIDATED", missingKeys: [] }, "EG").state, "INACTIVE_UNVALIDATED");
  });

  it("non-validated hold hides class and reason even if present in row data", () => {
    const hidden = providerHoldView(SYNTHETIC_PROVIDER_SNAPSHOT.holds[1]!);
    assert.equal(hidden.showClassAndReason, false);
    assert.equal(hidden.classLabelKey, null);
    assert.equal(hidden.reasonLabelKey, null);
    assert.equal(hidden.legalStateLabelKey, "noticeUnvalidated");

    const shown = providerHoldView(SYNTHETIC_PROVIDER_SNAPSHOT.holds[0]!);
    assert.equal(shown.showClassAndReason, true);
    assert.equal(shown.classLabelKey, "hClassDispute");
    assert.equal(shown.reasonLabelKey, "hReasonDocs");
  });

  it("6 balance buckets per currency and exact integer minor formatting without floats", () => {
    const cards = balanceCardsForCurrency(SYNTHETIC_PROVIDER_SNAPSHOT.balances[0]!);
    assert.deepEqual(cards.map((c) => c.bucket), ["avail", "pending", "reserved", "held", "negative", "inTransit"]);
    assert.deepEqual(cards.map((c) => c.amountMinor), [120000, 45000, 15000, 90000, 0, 30000]);
    assert.throws(() => balanceCardsForCurrency({ ...SYNTHETIC_PROVIDER_SNAPSHOT.balances[0]!, heldMinor: -1 }), /INVALID_MINOR_AMOUNT/);
    assert.throws(() => balanceCardsForCurrency({ ...SYNTHETIC_PROVIDER_SNAPSHOT.balances[0]!, heldMinor: 1.5 }), /INVALID_MINOR_AMOUNT/);
    assert.equal(formatMinorDisplay(125000), "1,250.00");
    assert.equal(formatMinorDisplay(5), "0.05");
    assert.equal(formatMinorDisplay(0), "0.00");
    assert.equal(payoutNetConsistent(SYNTHETIC_PROVIDER_SNAPSHOT.upcomingPayouts[0]!), true);
    assert.equal(payoutNetConsistent({ ...SYNTHETIC_PROVIDER_SNAPSHOT.upcomingPayouts[0]!, netMinor: 99999 }), false);
    assert.equal(validateReasonedDraft(draft, DISPUTE_REASON_CODES).ok, true);
  });

  it("four locale JSON catalogues have identical keys, script rules and zero T3-held keys under repo isCriticalKey", () => {
    const enKeys = Object.keys(en).sort();
    assert.equal(enKeys.length, 83);
    for (const d of [ar, fr, es]) assert.deepEqual(Object.keys(d).sort(), enKeys);
    for (const [k, v] of Object.entries(ar)) {
      assert.ok(v.trim().length > 0);
      assert.match(v, /[\u0600-\u06FF]/, k);
    }
    for (const d of [en, fr, es]) for (const [k, v] of Object.entries(d)) assert.doesNotMatch(v, /[\u0600-\u06FF]/, k);
    for (const v of Object.values(fr)) assert.doesNotMatch(v, /[A-Za-zÀ-ÿ0-9] [?!;:](\s|$)/);
    for (const k of enKeys) {
      assert.equal(isCriticalKey(`providerDesk.${k}`), false, `unexpected T3 hold on providerDesk.${k}`);
      assert.ok(!k.endsWith("_one") && !k.endsWith("_other"));
    }
  });
});
