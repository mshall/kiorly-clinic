import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allowedActions, buildOverview, can, mayAuthorizeResult, roleGroup, type Fact } from "./patient360.core";
import { dedupeSubmissions, evaluate, percentile, previewReuse, report, requirements, type Timing } from "./registration-context.core";
import { attemptClaim, evaluateProof, IllegalTransition, recheckClaimed, reissue, reverseClaim, transition, publicResponse, type ClaimRecord, type ProofContext } from "./guest-claim.core";
import { modelRun, modeledReport, OverrideRejected, requirementsWithOverrides } from "./registration-model.core";
import { PersonGraph, RelationshipError } from "./relationships.core";
import { ChangeCenter, addVersion, compareFields, type Ports, type Recipient } from "./sync-change.core";

const link = { verification: "IA2", linkStatus: "LINKED", provider: "p1", branch: "b1" };
const F = (o: Partial<Fact> & Pick<Fact, "id" | "section" | "sensitivity">): Fact => ({ provenance: "CLINICIAN_ISSUED", source: "clinic", updatedAt: "2026-12-01", facilityId: "f1", label: o.id, data: {}, ...o });

describe("V2-02 Patient 360", () => {
  const facts: Fact[] = [
    F({ id: "v1", section: "VISITS", sensitivity: "ADMIN", data: { date: "d", diagnosis: "X", fee: 5 }, clinicalFields: ["diagnosis"] }),
    F({ id: "bal", section: "BALANCES", sensitivity: "FINANCIAL", data: { due: 50 } }),
    F({ id: "dx", section: "CLINICAL", sensitivity: "CLINICAL", data: { dx: "Y" } }),
    F({ id: "doc", section: "DOCUMENTS", sensitivity: "CLINICAL", data: { name: "report" }, provenance: "IMPORTED" }),
    F({ id: "other", section: "VISITS", sensitivity: "ADMIN", facilityId: "f2" }),
    F({ id: "fam", section: "VISITS", sensitivity: "ADMIN", viaRelationshipId: "r1" }),
    F({ id: "self", section: "FOLLOW_UPS", sensitivity: "ADMIN", provenance: "SELF_REPORTED" }),
  ];
  const mk = (roles: string[], ch: "API" | "EXPORT" = "API", auth = {}) => buildOverview(facts, { userId: "u", roles, facilityId: "f1" }, { link, channel: ch }, auth);
  it("cashier settles without diagnoses or clinical sections", () => {
    const o = mk(["FINANCE_OFFICER"]);
    assert.ok(can(["FINANCE_OFFICER"], "SETTLE_PAYMENT"));
    assert.equal(o.sections.BALANCES?.items.length, 1);
    assert.equal(o.sections.CLINICAL, undefined);
    assert.equal(o.sections.DOCUMENTS, undefined);
    assert.ok(!JSON.stringify(o).includes("\"diagnosis\""));
  });
  it("receptionist visits are stripped of clinical fields, clinician sees them", () => {
    assert.equal("diagnosis" in (mk(["RECEPTIONIST"]).sections.VISITS!.items[0]), false);
    assert.equal((mk(["PHYSICIAN"]).sections.VISITS!.items[0] as { diagnosis: string }).diagnosis, "X");
  });
  it("other facility and relationship facts hidden, and export equals api", () => {
    const api = mk(["PHYSICIAN"]); const exp = mk(["PHYSICIAN"], "EXPORT");
    assert.deepEqual(api.sections, exp.sections);
    assert.ok(!api.sections.VISITS!.items.some((i) => i.id === "other" || i.id === "fam"));
    const allowed = mk(["PHYSICIAN"], "API", { crossFacility: (f: Fact) => f.id === "other", relationship: (f: Fact) => f.id === "fam" });
    assert.equal(allowed.sections.VISITS!.items.length, 3);
  });
  it("technician cannot authorize a result; clinician can; independence policy", () => {
    assert.equal(mayAuthorizeResult(["LAB_TECHNICIAN"], "t", "t").reason, "ROLE");
    assert.ok(mayAuthorizeResult(["PHYSICIAN"], "d", "t").ok);
    assert.equal(mayAuthorizeResult(["PHYSICIAN"], "d", "d", true).reason, "SELF_AUTHORIZATION");
    assert.ok(!allowedActions(["TECHNICIAN"]).includes("PUBLISH_REPORT"));
  });
  it("manager never inherits clinical sections; unknown role sees nothing; provenance kept apart", () => {
    assert.equal(mk(["CLINIC_ADMIN"]).sections.CLINICAL, undefined);
    assert.deepEqual(mk(["MYSTERY"]).navigation, []);
    assert.equal(roleGroup(["CLINIC_ADMIN", "PHYSICIAN"]), "CLINICIAN");
    assert.equal(mk(["RECEPTIONIST"]).sections.FOLLOW_UPS!.provenanceCounts.SELF_REPORTED, 1);
    assert.equal(mk(["PHYSICIAN"]).sections.DOCUMENTS!.provenanceCounts.IMPORTED, 1);
  });
  it("switching role changes navigation and actions at once", () => {
    const a = mk(["PHYSICIAN"]); const b = mk(["RECEPTIONIST"]);
    assert.ok(a.navigation.includes("CLINICAL") && !b.navigation.includes("CLINICAL"));
    assert.ok(a.actions.includes("PUBLISH_REPORT") && !b.actions.includes("PUBLISH_REPORT"));
  });
});

describe("V2-03 registration by context", () => {
  const base = { market: "EG", channel: "WALK_IN" as const, assurance: "IA1" as const };
  it("minimum fields per service; anonymous pharmacy only where the market allows", () => {
    assert.deepEqual(requirements({ ...base, service: "CLINIC_VISIT" }).required, ["name", "phone"]);
    const rules = { anonymousSaleMarkets: ["EG"], nationalIdMarkets: [] };
    assert.deepEqual(requirements({ ...base, service: "PHARMACY_SALE", anonymousRequested: true }, rules).required, []);
    assert.equal(requirements({ ...base, service: "PHARMACY_SALE", anonymousRequested: true }).required.length, 2);
  });
  it("dental plan fields at plan stage; lab and imaging need identifiers; nursing needs location; marketplace booking prerequisites only", () => {
    assert.ok(!requirements({ ...base, service: "DENTAL_PLAN", stage: "FIRST_VISIT" }).required.includes("insurancePlan"));
    assert.ok(requirements({ ...base, service: "DENTAL_PLAN", stage: "TREATMENT_PLAN" }).required.includes("planMemberId"));
    assert.ok(requirements({ ...base, service: "LAB_ORDER" }).required.includes("specimenId"));
    assert.ok(requirements({ ...base, service: "RADIOLOGY_STUDY" }).required.includes("studyId"));
    assert.ok(requirements({ ...base, service: "NURSING_VISIT" }).required.includes("serviceLocation"));
    const m = requirements({ ...base, service: "MARKETPLACE_BOOKING" });
    assert.ok(!m.required.includes("dob") && m.optional.length === 0);
  });
  it("manual route needs no Passport or smartphone; staff secrets are rejected", () => {
    const r = requirements({ ...base, channel: "MANUAL", service: "CLINIC_VISIT" });
    assert.equal(r.passportRequired, false); assert.equal(r.smartphoneRequired, false);
    const e = evaluate({ ...base, service: "CLINIC_VISIT" }, { name: "A", phone: "1", otp: "123456" });
    assert.ok(!e.ok && (e as { rejected: string[] }).rejected.includes("otp"));
    assert.ok(evaluate({ ...base, service: "CLINIC_VISIT" }, { name: "A", phone: "1" }).ok);
    assert.deepEqual((evaluate({ ...base, service: "CLINIC_VISIT" }, { name: "A" }) as { missing: string[] }).missing, ["phone"]);
  });
  it("reuse needs approval and preview", () => {
    const p = previewReuse({ ...base, service: "LAB_ORDER" }, [{ field: "name", value: "A", approvedForReuse: true, sourceOrg: "o" }, { field: "phone", value: "1", approvedForReuse: false, sourceOrg: "o" }]);
    assert.ok(p.needsConfirmation); assert.ok(p.ask.includes("phone") && !p.ask.includes("name"));
  });
  it("P50/P90, active vs verification, refusal and duplicate", () => {
    const t = (i: number, ms: number, ver: number, outcome: Timing["outcome"] = "CONFIRMED"): Timing => ({ sessionId: `s${i}`, product: "clinic", cohort: "EXISTING_UNCOMPLICATED", startedAt: 0, confirmedAt: outcome === "CONFIRMED" ? ms : null, verificationMs: ver, outcome });
    const rows = [...Array.from({ length: 10 }, (_, i) => t(i, 8000 + i * 500, 3000)), t(11, 0, 0, "REFUSED"), t(12, 0, 0, "DUPLICATE_SUBMISSION")];
    const [r] = report(rows);
    assert.equal(r.totalP50, 10000); assert.equal(r.totalP90, 12000); assert.equal(r.activeP50, 7000);
    assert.equal(r.meetsTarget, true); assert.deepEqual(r.blockers, { REFUSED: 1, DUPLICATE_SUBMISSION: 1 });
    assert.match(r.note, /FEWER_THAN_30/);
    assert.equal(percentile([], 50), null);
    assert.equal(dedupeSubmissions([{ key: "a", at: 0 }, { key: "a", at: 5000 }, { key: "b", at: 6000 }]).length, 2);
  });
});

describe("V2-04 guest conversion", () => {
  const ctx: ProofContext = { contactBoundAt: 100, contactRecycledAt: null, contactShared: false };
  const rec = (kind: ClaimRecord["assetKind"] = "RECEIPT", state: ClaimRecord["state"] = "ISSUED"): ClaimRecord => ({ id: "c1", version: 1, state, assetKind: kind, sourceType: "pharmacy", sourceId: "s1", ownerOrg: "o", claimantRef: null, expiresAt: 10_000, history: [] });
  const asset = { releaseStatus: "RELEASED" as const };
  it("weak proof never unlocks, medical needs identity plus clean contact", () => {
    assert.equal(evaluateProof("RECEIPT", ["RECEIPT_PHOTO", "INVOICE_NUMBER", "TOKEN_POSSESSION", "SHARED_PHONE_OTP"], ctx), "INSUFFICIENT");
    assert.equal(evaluateProof("RECEIPT", ["CONTACT_OTP"], ctx), "SUFFICIENT");
    assert.equal(evaluateProof("LAB_RESULT", ["CONTACT_OTP"], ctx), "INSUFFICIENT");
    assert.equal(evaluateProof("LAB_RESULT", ["CONTACT_OTP", "IDENTITY_IA2", "DOB_MATCH"], ctx), "SUFFICIENT");
    assert.equal(evaluateProof("LAB_RESULT", ["CONTACT_OTP", "IDENTITY_IA2", "NATIONAL_ID_MATCH"], { ...ctx, contactShared: true }), "REVIEW");
    assert.equal(evaluateProof("LAB_RESULT", ["CONTACT_OTP", "IDENTITY_IA2", "DOB_MATCH"], { ...ctx, contactRecycledAt: 200 }), "REVIEW");
  });
  it("claim succeeds once; all outcomes give the same public body", () => {
    const ok = attemptClaim({ record: rec(), claimantRef: "A", proofs: ["CONTACT_OTP"], proofCtx: ctx, asset, now: 5, expectedVersion: 1 });
    assert.equal(ok.outcome, "CLAIMED"); assert.equal(ok.record!.state, "CLAIMED");
    const miss = attemptClaim({ record: null, claimantRef: "A", proofs: [], proofCtx: ctx, asset: null, now: 5, expectedVersion: 1 });
    const bad = attemptClaim({ record: rec(), claimantRef: "A", proofs: ["RECEIPT_PHOTO"], proofCtx: ctx, asset, now: 5, expectedVersion: 1 });
    assert.deepEqual(ok.response, miss.response); assert.deepEqual(miss.response, bad.response);
    assert.equal(ok.sideEffects.marketplaceActivation, false);
  });
  it("simultaneous claimants: stale version loses, competing sufficient claim disputes", () => {
    const r = rec();
    const a = attemptClaim({ record: r, claimantRef: "A", proofs: ["CONTACT_OTP"], proofCtx: ctx, asset, now: 5, expectedVersion: 1 });
    const b = attemptClaim({ record: r, claimantRef: "B", proofs: ["CONTACT_OTP"], proofCtx: ctx, asset, now: 5, expectedVersion: 99 });
    assert.equal(b.outcome, "STALE");
    const c = attemptClaim({ record: a.record, claimantRef: "B", proofs: ["CONTACT_OTP"], proofCtx: ctx, asset, now: 6, expectedVersion: a.record!.version });
    assert.equal(c.outcome, "COMPETING_CLAIM"); assert.equal(c.record!.state, "DISPUTED"); assert.equal(c.accessGranted, false);
    const d = attemptClaim({ record: a.record, claimantRef: "B", proofs: ["RECEIPT_PHOTO"], proofCtx: ctx, asset, now: 6, expectedVersion: a.record!.version });
    assert.equal(d.outcome, "INSUFFICIENT_PROOF"); assert.equal(d.record!.state, "CLAIMED");
  });
  it("revoked release blocks medical claim; late revoke disputes a claimed asset; expiry; refund keeps claim", () => {
    const med = rec("LAB_RESULT");
    assert.equal(attemptClaim({ record: med, claimantRef: "A", proofs: ["CONTACT_OTP", "IDENTITY_IA2", "DOB_MATCH"], proofCtx: ctx, asset: { releaseStatus: "REVOKED" }, now: 5, expectedVersion: 1 }).outcome, "RELEASE_NOT_ACTIVE");
    const won = attemptClaim({ record: med, claimantRef: "A", proofs: ["CONTACT_OTP", "IDENTITY_IA2", "DOB_MATCH"], proofCtx: ctx, asset, now: 5, expectedVersion: 1 });
    const re = recheckClaimed(won.record!, { releaseStatus: "REVOKED" }, 9);
    assert.equal(re.access, false); assert.equal(re.record.state, "DISPUTED");
    assert.equal(attemptClaim({ record: rec(), claimantRef: "A", proofs: ["CONTACT_OTP"], proofCtx: ctx, asset, now: 20_000, expectedVersion: 1 }).outcome, "EXPIRED");
    const pay = attemptClaim({ record: rec("PAYMENT"), claimantRef: "A", proofs: ["CONTACT_OTP"], proofCtx: ctx, asset: { releaseStatus: "RELEASED", financialStatus: "REFUNDED" }, now: 5, expectedVersion: 1 });
    assert.equal(recheckClaimed(pay.record!, { releaseStatus: "RELEASED", financialStatus: "REFUNDED" }, 6).financialView, "REFUNDED");
  });
  it("reversal needs two reviewers, is terminal, and reissue starts clean; illegal moves refused", () => {
    const won = attemptClaim({ record: rec(), claimantRef: "A", proofs: ["CONTACT_OTP"], proofCtx: ctx, asset, now: 5, expectedVersion: 1 }).record!;
    assert.throws(() => reverseClaim(won, ["r1", "r1"], 7));
    const rev = reverseClaim(won, ["r1", "r2"], 7);
    assert.equal(rev.state, "REVERSED"); assert.equal(rev.claimantRef, null);
    assert.throws(() => transition(rev, "CLAIMED", rev.version, "x", "x", 8), IllegalTransition);
    assert.equal(reissue(rev, "c2", 9, 1000).state, "ISSUED");
    assert.throws(() => reissue(won, "c3", 9, 1000));
    assert.equal(publicResponse("CLAIMED").marketingEnrolled, false);
  });
});

describe("V2-05 relationships and merge", () => {
  const mkg = () => { let t = 1000; return new PersonGraph(() => ++t); };
  it("relationship is not consent, and nothing is transitive", () => {
    const g = mkg();
    g.addRelationship({ fromPerson: "A", toPerson: "B", orgId: null, localRecordKey: null, market: "EG", type: "GUARDIAN_OF", origin: "CLAIM", purpose: "care", scope: ["REPORT"], effectiveFrom: 0, effectiveTo: null, status: "ACTIVE" });
    assert.equal(g.mayAccess("A", "B", "REPORT").reason, "NO_GRANT");
    g.addRelationship({ fromPerson: "B", toPerson: "C", orgId: null, localRecordKey: null, market: "EG", type: "GUARDIAN_OF", origin: "CLAIM", purpose: "care", scope: ["REPORT"], effectiveFrom: 0, effectiveTo: null, status: "ACTIVE", grantRefs: ["g2"] });
    g.addGrant({ id: "g2", subjectPerson: "C", granteePerson: "B", scope: ["REPORT"], status: "ACTIVE", expiresAt: null });
    assert.ok(g.mayAccess("B", "C", "REPORT").allow);
    assert.equal(g.mayAccess("A", "C", "REPORT").reason, "NO_DIRECT_RELATIONSHIP");
  });
  it("grant revocation and relationship revocation stop access", () => {
    const g = mkg();
    const r = g.addRelationship({ fromPerson: "A", toPerson: "B", orgId: null, localRecordKey: null, market: "EG", type: "PARENT_OF", origin: "PATIENT_DECLARED", purpose: "care", scope: ["REPORT"], effectiveFrom: 0, effectiveTo: null, status: "ACTIVE", grantRefs: ["g"] });
    g.addGrant({ id: "g", subjectPerson: "B", granteePerson: "A", scope: ["REPORT"], status: "ACTIVE", expiresAt: null });
    assert.ok(g.mayAccess("A", "B", "REPORT").allow);
    g.revoke(r.id, "u", "ended");
    assert.equal(g.mayAccess("A", "B", "REPORT").reason, "RELATIONSHIP_NOT_ACTIVE");
    assert.equal(g.relationships.get(r.id)!.revocations.length, 1);
  });
  it("two facilities register the same number: separate namespaces ok, same namespace second loses", () => {
    const g = mkg();
    g.registerLocalRecord("o1", "mrn", "100", "P"); g.registerLocalRecord("o2", "mrn", "100", "P");
    assert.throws(() => g.registerLocalRecord("o1", "mrn", "100", "Q"), RelationshipError);
  });
  it("one patient with 50 records merges and unmerges without copies or losses", () => {
    const g = mkg();
    for (let i = 0; i < 50; i++) g.registerLocalRecord(`o${i % 5}`, "mrn", `n${i}`, i < 30 ? "P1" : "P2");
    g.addRelationship({ fromPerson: "P2", toPerson: "X", orgId: null, localRecordKey: null, market: "EG", type: "CAREGIVER_OF", origin: "IMPORTED", purpose: "care", scope: ["REPORT"], effectiveFrom: 0, effectiveTo: null, status: "ACTIVE" });
    g.addGrant({ id: "old", subjectPerson: "P2", granteePerson: "D", scope: ["REPORT"], status: "ACTIVE", expiresAt: null });
    const before = [...g.records.values()].map((r) => `${r.key}:${r.personRef}`).sort();
    const { op, reconcile } = g.merge("P1", "P2", "u", "dup");
    assert.equal(g.recordsOf("P1").length, 50); assert.equal(g.records.size, 50);
    assert.deepEqual(reconcile.revalidateGrants, ["old"]); assert.equal(reconcile.events[0].type, "person.merged");
    g.mintGrant({ id: "new", subjectPerson: "P1", granteePerson: "D", scope: ["REPORT"], status: "ACTIVE", expiresAt: null });
    const u = g.unmerge(op.id, "u2");
    assert.deepEqual([...g.records.values()].map((r) => `${r.key}:${r.personRef}`).sort(), before);
    assert.deepEqual(u.reconcile.revokeGrants, ["new"]); assert.equal(g.grants.get("new")!.status, "REVOKED");
    assert.equal(g.grants.get("old")!.status, "ACTIVE");
    assert.equal([...g.relationships.values()][0].fromPerson, "P2");
    assert.throws(() => g.unmerge(op.id, "u"), /ALREADY_REVERSED/);
  });
  it("a later merge blocks unmerging an earlier one", () => {
    const g = mkg(); g.registerLocalRecord("o", "m", "1", "A");
    const m1 = g.merge("A", "B", "u", "x"); g.merge("A", "C", "u", "x");
    assert.throws(() => g.unmerge(m1.op.id, "u"), /NEWER_MERGE_DEPENDS/);
    assert.throws(() => g.merge("A", "A", "u", "x"), /SELF_MERGE/);
  });
});

describe("V2-06 change center", () => {
  const eight = Array.from({ length: 8 }, (_, i) => `p${i + 1}`);
  const mkPorts = (state: { rec: Record<string, Recipient>; revoked: Set<string>; deliverLog: string[] }): Ports => ({
    now: () => 1,
    consentAllows: (_s, _f, r) => !state.revoked.has(r),
    recipient: (id) => state.rec[id],
    deliver: (id, c) => {
      const r = state.rec[id];
      if (!r.online) return { status: "OFFLINE" };
      if (c.baseRevision !== r.revision) return { status: "CONFLICT", currentRevision: r.revision };
      state.deliverLog.push(id); r.value = c.newValue; r.revision++; return { status: "OK", newRevision: r.revision };
    },
  });
  const fresh = () => {
    const rec: Record<string, Recipient> = {}; for (const p of eight) rec[p] = { id: p, revision: 3, value: "old", online: true };
    return { rec, revoked: new Set<string>(), deliverLog: [] as string[] };
  };
  const prop = (cc: ChangeCenter, cls: "PHONE" | "ALLERGY" | "ADDRESS" = "ADDRESS", sel = ["p2", "p3", "p4"], auth = sel) => cc.propose({ subject: "S", field: "address", fieldClass: cls, oldValue: "old", newValue: "new", baseRevision: 3, sourceOfTruth: "p1", proposedBy: "staff", selectedRecipients: sel, patientAuthorizedRecipients: auth });
  it("eight providers, three selected, one offline, one conflicting, one revoked before retry: separate outcomes", () => {
    const st = fresh(); st.rec.p3.online = false; st.rec.p4.revision = 7;
    const cc = new ChangeCenter(mkPorts(st));
    const c = prop(cc); cc.review(c, "patient", "PATIENT", true); cc.dispatch(c);
    const rep = Object.fromEntries(cc.report(c).map((r) => [r.recipient, r.disposition]));
    assert.deepEqual(rep, { p2: "DELIVERED", p3: "OFFLINE_QUEUED", p4: "CONFLICT" });
    for (const untouched of ["p5", "p6", "p7", "p8"]) assert.equal(st.rec[untouched].value, "old");
    assert.equal(cc.conflictQueue.length, 1); assert.equal(c.status, "DISPATCHED");
    st.rec.p3.online = true; st.revoked.add("p3");
    cc.retry(c, "p3");
    assert.equal(c.deliveries.p3.disposition, "CONSENT_BLOCKED"); assert.equal(st.rec.p3.value, "old");
    cc.resolveConflict(c, "p4", "INCOMING", "op");
    assert.equal(c.deliveries.p4.disposition, "DELIVERED"); assert.equal(cc.conflictQueue.length, 0);
  });
  it("clinical assertion needs a clinician; patient or proposer cannot approve it; nothing delivered before review", () => {
    const st = fresh(); const cc = new ChangeCenter(mkPorts(st));
    const c = prop(cc, "ALLERGY");
    cc.review(c, "patient", "PATIENT", true); assert.equal(c.status, "AWAITING_REVIEW");
    assert.throws(() => cc.dispatch(c), /NOT_REVIEWED/); assert.equal(st.deliverLog.length, 0);
    cc.review(c, "doc", "CLINICIAN", true); assert.equal(c.status, "REVIEWED");
    const c2 = prop(cc, "PHONE"); cc.review(c2, "sys", "SYSTEM", true); assert.equal(c2.status, "REVIEWED");
  });
  it("unauthorized recipient is dropped, loops prevented, already current skipped, rejection reason kept", () => {
    const st = fresh(); st.rec.p5.value = "new";
    const cc = new ChangeCenter({ ...mkPorts(st), deliver: (id, c) => id === "p2" ? { status: "REJECT", reason: "SCHEMA" } : mkPorts(st).deliver(id, c) });
    const c = cc.propose({ subject: "S", field: "address", fieldClass: "ADDRESS", oldValue: "old", newValue: "new", baseRevision: 3, sourceOfTruth: "p1", proposedBy: "s", selectedRecipients: ["p1", "p2", "p3", "p5"], patientAuthorizedRecipients: ["p1", "p2", "p5"] });
    cc.review(c, "patient", "PATIENT", true); cc.dispatch(c);
    const r = Object.fromEntries(cc.report(c).map((x) => [x.recipient, x]));
    assert.equal(r.p1.disposition, "SKIPPED_LOOP"); assert.equal(r.p2.reason, "SCHEMA"); assert.equal(r.p3.disposition, "SKIPPED_NOT_SELECTED"); assert.equal(r.p5.disposition, "SKIPPED_ALREADY_CURRENT");
    assert.equal(c.status, "CLOSED");
  });
  it("field comparison and document versions never overwrite", () => {
    assert.deepEqual(compareFields({ a: "1", b: "2" }, { a: "1", b: "3" }).filter((d) => d.changed).map((d) => d.field), ["b"]);
    let h = addVersion([], "h1", 1, "u"); h = addVersion(h, "h1", 2, "u"); h = addVersion(h, "h2", 3, "u");
    assert.equal(h.length, 2); assert.equal(h[1].supersedes, 1); assert.equal(h[0].contentHash, "h1");
  });
});

describe("V2-03 overrides and modeled timing", () => {
  const base = { market: "EG", channel: "WALK_IN" as const, assurance: "IA1" as const };
  it("admin overrides add and remove fields, most specific wins, floors cannot be removed", () => {
    const ctx = { ...base, service: "CLINIC_VISIT" as const };
    const ov = [{ market: "EG", service: "CLINIC_VISIT" as const, channel: null, assurance: null, add: ["dob" as const], remove: [] }, { market: "EG", service: "CLINIC_VISIT" as const, channel: "WALK_IN", assurance: null, add: [], remove: ["dob" as const] }];
    assert.deepEqual(requirementsWithOverrides(ctx, ov).required.sort(), ["name", "phone"]);
    assert.deepEqual(requirementsWithOverrides({ ...ctx, channel: "PHONE" }, ov).required.sort(), ["dob", "name", "phone"]);
    assert.throws(() => requirementsWithOverrides({ ...base, service: "LAB_ORDER" }, [{ market: "EG", service: "LAB_ORDER", channel: null, assurance: null, add: [], remove: ["specimenId"] }]), OverrideRejected);
    assert.equal(requirementsWithOverrides(ctx, [{ market: "XX", service: "CLINIC_VISIT", channel: null, assurance: null, add: ["dob"], remove: [] }]).applied, 0);
  });
  it("modeled report is labelled MODELED_NOT_MEASURED, reuse makes the returning cohort faster, receipt link has no verification wait", () => {
    const r = modeledReport(["CLINIC_VISIT", "PHARMACY_SALE", "LAB_ORDER", "DENTAL_PLAN", "RADIOLOGY_STUDY", "NURSING_VISIT"], base);
    assert.equal(r.label, "MODELED_NOT_MEASURED");
    assert.equal(r.rows.length, 18);
    const get = (p: string, c: string) => r.rows.find((x) => x.product === p && x.cohort === c)!;
    assert.ok(get("CLINIC_VISIT", "EXISTING_UNCOMPLICATED").p50! < get("CLINIC_VISIT", "FIRST_VISIT").p50!);
    assert.equal(modelRun("PHARMACY_SALE", "RECEIPT_LINK", base).verificationMs, 0);
    assert.ok(get("CLINIC_VISIT", "EXISTING_UNCOMPLICATED").meetsTarget !== null);
  });
});
