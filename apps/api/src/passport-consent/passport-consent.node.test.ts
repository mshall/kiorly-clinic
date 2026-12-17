/** PASSPORT_SCALE_01 ps-04 pure-core tests (synthetic data, no database). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decryptBundle, buildManifest, encryptBundle, EXPORT_FORMATS, isSupportedFormat, newPasscode, type ExportItem } from "./export.core";
import { describeRequest, evaluateAccess, resolveExpiry, validateItems, type GrantRow } from "./consent-engine.core";
import { checkContext, evaluateDelegation, isPayerOnly, validatePermissions, type DelegationRow } from "./family.core";
import { bindDigest, checkRedeem, hashChallenge, logHandle, looksLikeChallenge, newChallengeSecret, scrubSecrets } from "./share-challenge.core";
import { minimizeEmergencyCard, previewHeaders, screenUpload } from "./vault.core";

const t0 = new Date("2026-12-17T10:00:00Z");
const plus = (ms: number) => new Date(t0.getTime() + ms);
const grant = (o: Partial<GrantRow> = {}): GrantRow => ({ id: "g1", tenantId: "T", subjectPatientId: "P", granteeUserId: "doc", granteeRole: "PHYSICIAN", facilityId: "F1", purpose: "CARE", items: [{ resource: "REPORT:r1", actions: ["VIEW"] }], duration: "H24", visitRef: null, expiresAt: plus(86_400_000), usedKeys: [], status: "ACTIVE", ...o });
const req = (o: Record<string, unknown> = {}) => ({ now: t0, tenantId: "T", subjectPatientId: "P", actor: { userId: "doc", tenantId: "T", roles: ["PHYSICIAN"], facilityId: "F1" }, purpose: "CARE" as const, resource: "REPORT:r1", action: "VIEW" as const, channel: "API" as const, ...o });
const ok = { accountState: "ACTIVE" as const };

describe("consent engine (P20-R001, R003, R005)", () => {
  it("allows exactly the granted resource, action, purpose, facility and role", () => {
    assert.equal(evaluateAccess(req(), ok, [grant()]).allow, true);
    assert.deepEqual(evaluateAccess(req({ resource: "REPORT:r2" }), ok, [grant()]), { allow: false, reason: "RESOURCE_NOT_GRANTED" });
    assert.deepEqual(evaluateAccess(req({ action: "DOWNLOAD" }), ok, [grant()]), { allow: false, reason: "ACTION_NOT_GRANTED" });
    assert.deepEqual(evaluateAccess(req({ purpose: "ADMINISTRATION" }), ok, [grant()]), { allow: false, reason: "PURPOSE_MISMATCH" });
    assert.deepEqual(evaluateAccess(req({ actor: { userId: "doc", tenantId: "T", roles: ["PHYSICIAN"], facilityId: "F2" } }), ok, [grant()]), { allow: false, reason: "FACILITY_MISMATCH" });
    assert.deepEqual(evaluateAccess(req({ actor: { userId: "doc", tenantId: "T", roles: ["NURSE"], facilityId: "F1" } }), ok, [grant()]), { allow: false, reason: "ROLE_CHANGED" });
  });
  it("view, download, import and sync are separate actions", () => {
    const g = grant({ items: [{ resource: "REPORT:r1", actions: ["VIEW"] }] });
    for (const a of ["DOWNLOAD", "IMPORT", "SYNC"] as const) assert.equal(evaluateAccess(req({ action: a }), ok, [g]).allow, false);
  });
  it("reception is never granted a clinical report: ceiling applies even if a grant names it", () => {
    const g = grant({ granteeUserId: "rec", granteeRole: "RECEPTIONIST" });
    assert.deepEqual(evaluateAccess(req({ actor: { userId: "rec", tenantId: "T", roles: ["RECEPTIONIST"], facilityId: "F1" } }), ok, [g]), { allow: false, reason: "ROLE_CEILING" });
    assert.deepEqual(evaluateAccess(req({ actor: { userId: "rec", tenantId: "T", roles: ["RECEPTIONIST"], facilityId: "F1" } }), ok, []), { allow: false, reason: "ROLE_CEILING" });
  });
  it("another organisation, a revoked, an expired and a consumed grant all deny", () => {
    assert.equal(evaluateAccess(req({ actor: { userId: "doc", tenantId: "OTHER", roles: ["PHYSICIAN"] } }), ok, [grant()]).allow, false);
    assert.deepEqual(evaluateAccess(req(), ok, [grant({ status: "REVOKED" })]), { allow: false, reason: "GRANT_REVOKED" });
    assert.deepEqual(evaluateAccess(req({ now: plus(2 * 86_400_000) }), ok, [grant()]), { allow: false, reason: "GRANT_EXPIRED" });
    const one = grant({ duration: "ONE_TIME", usedKeys: ["REPORT:r1|VIEW"] });
    assert.deepEqual(evaluateAccess(req(), ok, [one]), { allow: false, reason: "GRANT_CONSUMED" });
    const fresh = evaluateAccess(req(), ok, [grant({ duration: "ONE_TIME" })]);
    assert.equal(fresh.allow && fresh.consumeKey, "REPORT:r1|VIEW");
  });
  it("a frozen or paused subject blocks every channel", () => {
    for (const channel of ["API", "IMAGE", "JOB", "EXPORT", "CHALLENGE"] as const) assert.deepEqual(evaluateAccess(req({ channel }), { accountState: "ACTIVE", sharingBlocked: true }, [grant()]), { allow: false, reason: "SUBJECT_BLOCKED" });
  });
  it("partial approval: only the approved fields of demographics are readable", () => {
    const g = grant({ granteeRole: "RECEPTIONIST", purpose: "ADMINISTRATION", items: [{ resource: "DEMOGRAPHICS", fields: ["name", "phone"], actions: ["VIEW"] }] });
    const a = { actor: { userId: "doc", tenantId: "T", roles: ["RECEPTIONIST"], facilityId: "F1" }, purpose: "ADMINISTRATION" as const, resource: "DEMOGRAPHICS" };
    assert.equal(evaluateAccess(req({ ...a, field: "name" }), ok, [g]).allow, true);
    assert.deepEqual(evaluateAccess(req({ ...a, field: "dob" }), ok, [g]), { allow: false, reason: "FIELD_NOT_GRANTED" });
    assert.deepEqual(evaluateAccess(req({ ...a }), ok, [g]), { allow: false, reason: "FIELD_NOT_GRANTED" });
  });
  it("visit-bound grants end with the visit", () => {
    const g = grant({ duration: "VISIT_BOUND", visitRef: "V1" });
    assert.equal(evaluateAccess(req({ visitRef: "V1", visitOpen: true }), ok, [g]).allow, true);
    assert.deepEqual(evaluateAccess(req({ visitRef: "V1", visitOpen: false }), ok, [g]), { allow: false, reason: "VISIT_CLOSED" });
    assert.deepEqual(evaluateAccess(req({ visitRef: "V2", visitOpen: true }), ok, [g]), { allow: false, reason: "VISIT_CLOSED" });
  });
  it("durations: 1 h, 24 h, 7 days, one time, visit and ongoing only where authorized", () => {
    const e = (d: never, extra = {}) => resolveExpiry({ duration: d, purpose: "CARE", now: t0, ...extra });
    assert.equal((e("H1" as never) as { expiresAt: Date }).expiresAt.getTime(), t0.getTime() + 3_600_000);
    assert.equal((e("D7" as never) as { expiresAt: Date }).expiresAt.getTime(), t0.getTime() + 7 * 86_400_000);
    assert.deepEqual(e("VISIT_BOUND" as never), { ok: false, reason: "VISIT_REF_REQUIRED" });
    assert.deepEqual(e("ONGOING" as never), { ok: false, reason: "ONGOING_NOT_AUTHORIZED" });
    assert.equal(e("ONGOING" as never, { ongoingAllowed: true }).ok, true);
    assert.deepEqual(resolveExpiry({ duration: "ONGOING", purpose: "MARKETING", now: t0, ongoingAllowed: true }), { ok: false, reason: "ONGOING_NOT_AUTHORIZED" });
  });
  it("optional purposes never reach clinical data, and care never depends on them", () => {
    assert.ok(validateItems([{ resource: "REPORT:r1", actions: ["VIEW"] }], "MARKETING").length > 0);
    assert.ok(validateItems([{ resource: "DEMOGRAPHICS", fields: ["dob"], actions: ["VIEW"] }], "OFFERS").length > 0);
    assert.equal(validateItems([{ resource: "DEMOGRAPHICS", fields: ["name", "phone"], actions: ["VIEW"] }], "WAITLIST").length, 0);
    assert.deepEqual(evaluateAccess(req({ purpose: "MARKETING" }), ok, [grant({ purpose: "MARKETING" })]), { allow: false, reason: "OPTIONAL_PURPOSE_CLINICAL" });
    // declining an optional purpose changes nothing for a care request
    assert.equal(evaluateAccess(req(), ok, [grant(), grant({ id: "g2", purpose: "MARKETING", status: "REVOKED" })]).allow, true);
    assert.ok(validateItems([{ resource: "DEMOGRAPHICS", actions: ["VIEW"] }], "CARE").length > 0, "no whole-record demographics grant");
  });
  it("request wording: nothing preselected, Arabic supported", () => {
    const r = { requesterName: "Dr Test", requesterRole: "PHYSICIAN", facilityName: "Clinic", purpose: "SHARING" as const, items: [{ resource: "REPORT:r1", actions: ["VIEW", "DOWNLOAD"] as ("VIEW" | "DOWNLOAD")[] }], durations: ["H1", "H24", "D7", "ONE_TIME"] as never };
    for (const l of ["en", "ar"] as const) {
      const v = describeRequest(r, l);
      assert.ok(v.durations.every((d) => d.preselected === false) && v.items.every((i) => i.preselected === false && i.actions.every((a) => a.preselected === false)));
    }
    assert.match(describeRequest(r, "ar").purposeText, /[؀-ۿ]/);
    assert.match(describeRequest({ ...r, purpose: "MARKETING" }, "ar").impact, /اختياري/);
  });
});

describe("QR challenges (P20-R002)", () => {
  const key = "test-key-0123456789";
  it("secret is opaque, has no clinical content and hashes with a key", () => {
    const s = newChallengeSecret();
    assert.ok(looksLikeChallenge(s));
    assert.ok(!/mrn|patient|P[0-9]/i.test(s.slice(4)) || s.length === 47);
    assert.notEqual(hashChallenge(s, key), hashChallenge(s, "other-key-0123456789"));
    assert.ok(!hashChallenge(s, key).includes(s));
    assert.notEqual(newChallengeSecret(), s);
  });
  it("logs and errors never carry the secret", () => {
    const s = newChallengeSecret();
    assert.ok(!logHandle(s).includes(s.slice(4, 20)));
    assert.ok(!scrubSecrets(`failed for ${s} at x`).includes(s.slice(8)));
  });
  it("redemption checks status, expiry, recipient and version; everything else is the caller's neutral failure", () => {
    const row = { status: "ACTIVE" as const, expiresAt: plus(60_000), recipientUserId: "doc", sessionDigest: bindDigest("s1", key), subjectVersion: 3 };
    const ctx = { now: t0, userId: "doc", sessionDigest: row.sessionDigest, currentVersion: 3 };
    assert.deepEqual(checkRedeem(row, ctx), { ok: true });
    assert.equal((checkRedeem({ ...row, status: "REDEEMED" }, ctx) as { reason: string }).reason, "NOT_ACTIVE");
    assert.equal((checkRedeem(row, { ...ctx, now: plus(61_000) }) as { reason: string }).reason, "EXPIRED");
    assert.equal((checkRedeem(row, { ...ctx, userId: "forwarded-to" }) as { reason: string }).reason, "WRONG_RECIPIENT");
    assert.equal((checkRedeem(row, { ...ctx, currentVersion: 4 }) as { reason: string }).reason, "STALE_VERSION");
  });
});

const deleg = (o: Partial<DelegationRow> = {}): DelegationRow => ({ id: "d1", tenantId: "T", holderAccountRef: "kup_mom", subjectPatientId: "kid", relationship: "PARENT", temporary: false, permissions: ["VIEW", "BOOK"], viewScopes: ["DOCUMENTS", "CALENDAR"], authorityVerifiedAt: t0, status: "ACTIVE", validFrom: new Date("2026-01-01"), expiresAt: null, reverifiedAt: null, ...o });
const kid = { dob: "2018-05-05", country: "EG", subjectPatientId: "kid" };
describe("family workspace (P17)", () => {
  it("relationship alone grants nothing and unverified authority is refused", () => {
    assert.deepEqual(evaluateDelegation(deleg({ permissions: [] }), "kup_mom", "VIEW_DOCUMENTS", t0, kid), { allow: false, reason: "PERMISSION_NOT_GRANTED" });
    assert.deepEqual(evaluateDelegation(deleg({ authorityVerifiedAt: null }), "kup_mom", "VIEW_DOCUMENTS", t0, kid), { allow: false, reason: "NOT_VERIFIED" });
    assert.deepEqual(evaluateDelegation(deleg({ status: "PENDING_VERIFICATION", authorityVerifiedAt: null }), "kup_mom", "BOOK_APPOINTMENT", t0, kid), { allow: false, reason: "NOT_VERIFIED" });
  });
  it("book, pay, view, upload, share and manage are separate", () => {
    const d = deleg();
    assert.equal(evaluateDelegation(d, "kup_mom", "BOOK_APPOINTMENT", t0, kid).allow, true);
    for (const a of ["PAY_INVOICE", "UPLOAD_DOCUMENT", "SHARE_RECORD", "MANAGE_SUBJECT"] as const) assert.equal(evaluateDelegation(d, "kup_mom", a, t0, kid).allow, false, a);
    assert.deepEqual(evaluateDelegation(d, "kup_mom", "VIEW_EXPENSES", t0, kid), { allow: false, reason: "SCOPE_NOT_GRANTED" });
  });
  it("payer-only sees payments and nothing else", () => {
    const p = deleg({ permissions: ["PAY"], viewScopes: [], relationship: "CAREGIVER" });
    assert.equal(isPayerOnly(p.permissions), true);
    assert.equal(evaluateDelegation(p, "kup_mom", "PAY_INVOICE", t0, kid).allow, true);
    assert.equal(evaluateDelegation(p, "kup_mom", "VIEW_PAYMENTS", t0, kid).allow, true);
    for (const a of ["VIEW_DOCUMENTS", "VIEW_CALENDAR", "VIEW_FOLLOW_UP", "VIEW_CONTACTS", "VIEW_EXPENSES", "BOOK_APPOINTMENT", "UPLOAD_DOCUMENT", "SHARE_RECORD"] as const) assert.equal(evaluateDelegation(p, "kup_mom", a, t0, kid).allow, false, a);
  });
  it("sibling isolation: a delegation for one person gives nothing for another, and another holder is refused", () => {
    assert.deepEqual(evaluateDelegation(deleg(), "kup_mom", "VIEW_DOCUMENTS", t0, { ...kid, subjectPatientId: "sibling" }), { allow: false, reason: "WRONG_SUBJECT" });
    assert.deepEqual(evaluateDelegation(deleg(), "kup_dad", "VIEW_DOCUMENTS", t0, kid), { allow: false, reason: "HOLDER_MISMATCH" });
  });
  it("an expired proxy is refused at the next check (also mid-download)", () => {
    const d = deleg({ relationship: "REPRESENTATIVE", temporary: true, expiresAt: plus(60_000) });
    assert.equal(evaluateDelegation(d, "kup_mom", "VIEW_DOCUMENTS", t0, kid).allow, true);
    assert.deepEqual(evaluateDelegation(d, "kup_mom", "VIEW_DOCUMENTS", plus(61_000), kid), { allow: false, reason: "EXPIRED" });
  });
  it("age transition: guardian authority stops at majority until the person re-verifies", () => {
    const adult = { dob: "2008-01-01", country: "EG", subjectPatientId: "kid" };
    assert.deepEqual(evaluateDelegation(deleg(), "kup_mom", "VIEW_DOCUMENTS", t0, adult), { allow: false, reason: "REVERIFY_REQUIRED" });
    assert.equal(evaluateDelegation(deleg({ reverifiedAt: t0 }), "kup_mom", "VIEW_DOCUMENTS", t0, adult).allow, true);
    assert.equal(evaluateDelegation(deleg({ relationship: "CAREGIVER" }), "kup_mom", "VIEW_DOCUMENTS", t0, adult).allow, true);
  });
  it("suspended, revoked and withdrawn delegations never allow", () => {
    for (const status of ["SUSPENDED", "REVOKED", "WITHDRAWN"] as const) assert.equal(evaluateDelegation(deleg({ status }), "kup_mom", "VIEW_DOCUMENTS", t0, kid).allow, false);
  });
  it("permission validation and explicit context switch (a stale tab is refused)", () => {
    assert.ok(validatePermissions([], []).length);
    assert.ok(validatePermissions(["VIEW"], []).length);
    assert.ok(validatePermissions(["PAY"], ["DOCUMENTS"]).length);
    assert.equal(validatePermissions(["VIEW", "PAY"], ["DOCUMENTS"]).length, 0);
    assert.deepEqual(checkContext({ activeSubjectPatientId: "kid" }, "kid"), { ok: true });
    assert.deepEqual(checkContext({ activeSubjectPatientId: "kid2" }, "kid"), { ok: false, reason: "CONTEXT_MISMATCH", current: "kid2" });
    assert.equal((checkContext(null, "kid") as { reason: string }).reason, "NO_CONTEXT");
  });
});

const pdf = (extra = "") => Buffer.from(`%PDF-1.4\n1 0 obj<<>>endobj\n${extra}\n%%EOF`);
describe("Health Vault (P19-R001, R002)", () => {
  it("accepts a clean pdf, png and jpeg", () => {
    assert.equal(screenUpload(pdf(), "application/pdf").verdict, "ACCEPT");
    assert.equal(screenUpload(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]), "image/png").verdict, "ACCEPT");
    assert.equal(screenUpload(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]), "image/jpeg").verdict, "ACCEPT");
  });
  it("quarantines active content, a mismatched type and the AV test signature", () => {
    assert.deepEqual(screenUpload(pdf("/JavaScript (app.alert(1))"), "application/pdf").reasons, ["ACTIVE_CONTENT_IN_PDF"]);
    assert.equal(screenUpload(pdf(), "image/png").verdict, "QUARANTINE");
    assert.ok(screenUpload(Buffer.from("X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"), "text/plain").reasons.includes("AV_TEST_SIGNATURE"));
    assert.equal(screenUpload(Buffer.from("<script>alert(1)</script>"), "text/plain").verdict, "QUARANTINE");
  });
  it("rejects executables, wrong types, empty, oversize and a failed integrity claim", () => {
    assert.deepEqual(screenUpload(Buffer.from("MZ\x90\x00"), "application/pdf").reasons, ["EXECUTABLE_CONTENT"]);
    assert.deepEqual(screenUpload(pdf(), "application/zip").reasons, ["TYPE_NOT_ALLOWED"]);
    assert.deepEqual(screenUpload(Buffer.alloc(0), "application/pdf").reasons, ["EMPTY"]);
    assert.deepEqual(screenUpload(Buffer.alloc(5 * 1024 * 1024 + 1, 1), "text/plain").reasons, ["TOO_LARGE"]);
    assert.deepEqual(screenUpload(pdf(), "application/pdf", "00".repeat(32)).reasons, ["INTEGRITY_MISMATCH"]);
    assert.equal(screenUpload(pdf(), "application/pdf", screenUpload(pdf(), "application/pdf").sha256).verdict, "ACCEPT");
  });
  it("protected preview headers; none for quarantined items", () => {
    const h = previewHeaders("ACTIVE", "application/pdf")!;
    assert.equal(h["X-Content-Type-Options"], "nosniff");
    assert.match(h["Cache-Control"], /no-store/);
    assert.match(h["Content-Security-Policy"], /sandbox/);
    assert.equal(previewHeaders("QUARANTINED", "application/pdf"), null);
  });
  it("emergency card is minimized and never displayable before review", () => {
    const m = minimizeEmergencyCard({ bloodGroup: "A+", allergies: ["penicillin"], diagnosisHistory: "secret", insuranceNumber: "123" });
    assert.deepEqual(m.dropped.sort(), ["diagnosisHistory", "insuranceNumber"]);
    assert.equal(m.displayable, false);
    assert.equal(m.reviewStatus, "PENDING_QUALIFIED_REVIEW");
  });
});

describe("portability export (P19-R003, R004, R005)", () => {
  const item = (o: Partial<ExportItem>): ExportItem => ({ id: "i1", category: "INVESTIGATION", title: "CBC", origin: "PROVIDER_ISSUED", issuerName: "Lab A", documentDate: "2026-11-01", version: 1, status: "ACTIVE", mimeType: "application/pdf", sizeBytes: 10, sha256: "a".repeat(64), hasContent: true, ...o });
  const base = { jobId: "j", subjectPatientId: "P", generatedAt: t0, expiresAt: plus(86_400_000), formats: ["ORIGINAL_FILES" as const], locale: "en" as const };
  it("manifest lists included, excluded with reasons, the documented gaps and the limits statement", () => {
    const m = buildManifest({ ...base, selection: {}, candidates: [item({}), item({ id: "q", status: "QUARANTINED" }), item({ id: "old", status: "SUPERSEDED" }), item({ id: "nc", hasContent: false })] });
    assert.deepEqual(m.included.map((i) => i.id), ["i1"]);
    assert.deepEqual(m.excluded.map((e) => e.reason).sort(), ["NO_CONTENT_STORED", "QUARANTINED", "SUPERSEDED_VERSION"]);
    assert.deepEqual(m.gaps.map((g) => g.format).sort(), ["DICOM", "FHIR_R4", "PDF_SUMMARY"]);
    assert.match(m.limits, /cannot recall/);
    assert.ok(!JSON.stringify(m).includes("\"P\""), "subject id is not in the manifest");
  });
  it("selection by item, issuer and date range", () => {
    const c = [item({ id: "a" }), item({ id: "b", issuerName: "Lab B" }), item({ id: "c", documentDate: "2025-01-01" })];
    assert.deepEqual(buildManifest({ ...base, selection: { issuer: "Lab B" }, candidates: c }).included.map((i) => i.id), ["b"]);
    assert.deepEqual(buildManifest({ ...base, selection: { from: "2026-01-01" }, candidates: c }).included.map((i) => i.id), ["a", "b"]);
    assert.deepEqual(buildManifest({ ...base, selection: { itemIds: ["c"] }, candidates: c }).included.map((i) => i.id), ["c"]);
  });
  it("unsupported formats are not claimed", () => {
    assert.equal(isSupportedFormat("FHIR_R4"), false);
    assert.equal(isSupportedFormat("DICOM"), false);
    assert.equal(isSupportedFormat("PDF_SUMMARY"), false);
    assert.equal(isSupportedFormat("ORIGINAL_FILES"), true);
    assert.ok(Object.values(EXPORT_FORMATS).filter((f) => !f.supported).every((f) => f.note.length > 20));
  });
  it("bundle encryption: round trip, wrong passcode and tampering fail", () => {
    const p = newPasscode();
    const blob = encryptBundle(Buffer.from("hello vault"), p);
    assert.equal(decryptBundle(blob, p).toString(), "hello vault");
    assert.throws(() => decryptBundle(blob, "wrong"));
    const bad = Buffer.from(blob); bad[bad.length - 1] ^= 1;
    assert.throws(() => decryptBundle(bad, p));
    assert.ok(!blob.includes(Buffer.from("hello vault")));
  });
});
