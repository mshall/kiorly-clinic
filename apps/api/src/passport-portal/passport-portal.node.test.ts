import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { facilityCode, hashPersonalCode, newPersonalCode, verifyFacilityCode, verifyPersonalCode, PERSONAL_CODE_LENGTH } from "./checkin-code.core";
import { canTransition, decideDelivery, inQuietHours, lockScreenText, INBOX_KINDS } from "./inbox.core";
import { decideInvite, sanitiseSource, TOUCHPOINTS } from "./touchpoints.core";
import { contrastWithWhite, deepLink, publicProjection, publicQrUrl, robotsFor, safeReturnUrl, validateSlug, widgetOriginAllowed, type PortalRow } from "./portal-profile.core";

const d = (s: string) => new Date(s);

describe("facility vs personal check-in codes", () => {
  it("facility code is stable per branch, differs across branches and tenants, and only verifies for its branch", () => {
    const a = facilityCode("s", "t1", "c1");
    assert.equal(a, facilityCode("s", "t1", "c1"));
    assert.notEqual(a, facilityCode("s", "t1", "c2"));
    assert.notEqual(a, facilityCode("s", "t2", "c1"));
    assert.ok(verifyFacilityCode("s", "t1", "c1", a.toLowerCase()));
    assert.ok(!verifyFacilityCode("s", "t1", "c2", a));
  });
  it("personal code verdicts: ok, expired, used, revoked, wrong branch, and unknown looks like wrong", () => {
    const code = newPersonalCode();
    assert.equal(code.length, PERSONAL_CODE_LENGTH);
    const h = hashPersonalCode(code, "p");
    const rec = { codeHash: h, clinicId: "c1", appointmentId: "a1", expiresAt: d("2026-12-17T10:10:00Z"), usedAt: null, revokedAt: null };
    const now = d("2026-12-17T10:00:00Z");
    assert.equal(verifyPersonalCode(rec, h, "c1", now), "OK");
    assert.equal(verifyPersonalCode(rec, h, "c2", now), "WRONG_BRANCH");
    assert.equal(verifyPersonalCode(rec, h, "c1", d("2026-12-17T10:10:00Z")), "EXPIRED");
    assert.equal(verifyPersonalCode({ ...rec, usedAt: now }, h, "c1", now), "USED");
    assert.equal(verifyPersonalCode({ ...rec, revokedAt: now }, h, "c1", now), "REVOKED");
    assert.equal(verifyPersonalCode(rec, hashPersonalCode("ZZZZZZZZ", "p"), "c1", now), "NOT_FOUND");
    assert.equal(verifyPersonalCode(null, h, "c1", now), "NOT_FOUND");
  });
  it("hash ignores spaces, hyphens and case, and depends on the pepper", () => {
    assert.equal(hashPersonalCode("ab-cd ef23", "p"), hashPersonalCode("ABCDEF23", "p"));
    assert.notEqual(hashPersonalCode("ABCDEF23", "p"), hashPersonalCode("ABCDEF23", "q"));
  });
});

describe("patient inbox", () => {
  it("state machine keeps queued, delivered, read and action completed apart", () => {
    assert.ok(canTransition("QUEUED", "DELIVERED"));
    assert.ok(!canTransition("QUEUED", "ACTION_COMPLETED"));
    assert.ok(canTransition("DELIVERED", "ACTION_COMPLETED"));
    assert.ok(!canTransition("ACTION_COMPLETED", "READ"));
    assert.ok(canTransition("FAILED", "QUEUED"));
  });
  it("lock-screen text exists in four locales for every kind and carries no digits (no amounts, dates or results)", () => {
    for (const k of INBOX_KINDS) for (const l of ["ar", "en", "fr", "es"] as const) {
      const t = lockScreenText(k, l);
      assert.ok(t.length > 0, `${k}/${l}`);
      assert.ok(!/\d/.test(t), `${k}/${l} must not carry digits`);
    }
  });
  it("quiet hours cross midnight and respect the patient's time zone", () => {
    const q = { startMin: 22 * 60, endMin: 7 * 60, tzOffsetMin: 120 };
    assert.ok(inQuietHours(d("2026-12-17T21:00:00Z"), q)); // 23:00 local
    assert.ok(inQuietHours(d("2026-12-17T03:00:00Z"), q)); // 05:00 local
    assert.ok(!inQuietHours(d("2026-12-17T10:00:00Z"), q)); // 12:00 local
    assert.ok(!inQuietHours(d("2026-12-17T21:00:00Z"), null));
  });
  const base = { kind: "BILL_READY" as const, now: d("2026-12-17T10:00:00Z"), quiet: null, marketingOptIn: false, snoozedUntil: null, expiresAt: null, existingDedupeKeys: new Set<string>(), dedupeKey: "k1", itemPatientId: "p1", activeSubjectId: "p1" };
  it("delivery decisions: wrong family subject, duplicate, promo opt-out, snooze, expiry, quiet hours with an urgent transactional exception", () => {
    assert.equal(decideDelivery(base).reason, "OK");
    assert.equal(decideDelivery({ ...base, activeSubjectId: "child" }).reason, "WRONG_SUBJECT");
    assert.equal(decideDelivery({ ...base, existingDedupeKeys: new Set(["k1"]) }).reason, "DUPLICATE");
    assert.equal(decideDelivery({ ...base, kind: "PROMOTION" }).reason, "PROMO_OPT_OUT");
    assert.equal(decideDelivery({ ...base, kind: "PROMOTION", marketingOptIn: true }).reason, "OK");
    assert.equal(decideDelivery({ ...base, snoozedUntil: d("2026-12-17T11:00:00Z") }).reason, "SNOOZED");
    assert.equal(decideDelivery({ ...base, expiresAt: d("2026-12-17T09:00:00Z") }).reason, "EXPIRED");
    const quiet = { startMin: 9 * 60, endMin: 11 * 60, tzOffsetMin: 0 };
    assert.equal(decideDelivery({ ...base, quiet }).reason, "QUIET_HOURS");
    assert.equal(decideDelivery({ ...base, quiet, urgent: true }).reason, "OK");
    assert.equal(decideDelivery({ ...base, kind: "PROMOTION", marketingOptIn: true, quiet, urgent: true }).reason, "QUIET_HOURS");
  });
});

describe("activation touchpoints", () => {
  it("lists all sixteen touchpoints", () => assert.equal(TOUCHPOINTS.length, 16));
  it("source keeps only campaign, channel, branch and locale: medical content is refused", () => {
    assert.deepEqual(sanitiseSource({ campaign: "winter", channel: "sms" }), { ok: true, value: { campaign: "winter", channel: "sms" } });
    const bad = sanitiseSource({ campaign: "x", diagnosis: "diabetes" });
    assert.equal(bad.ok, false);
  });
  const now = d("2026-12-17T10:00:00Z");
  const b = { touchpoint: "RECEPTION" as const, channel: "sms", now, accountActive: false, suppressed: false, quiet: null, history: [] };
  it("send, then block: active account, suppression, declined, cooldown, duplicate, quiet hours; an expired invite may be re-issued", () => {
    assert.equal(decideInvite(b).reason, "OK");
    assert.equal(decideInvite({ ...b, accountActive: true }).reason, "ALREADY_ACTIVE");
    assert.equal(decideInvite({ ...b, suppressed: true }).reason, "SUPPRESSED");
    assert.equal(decideInvite({ ...b, history: [{ touchpoint: "QUEUE", channel: "web", at: d("2026-12-10T10:00:00Z"), outcome: "DECLINED" }] }).reason, "DECLINED_RECENTLY");
    assert.equal(decideInvite({ ...b, history: [{ touchpoint: "QUEUE", channel: "web", at: d("2026-12-10T10:00:00Z"), outcome: "SENT" }] }).reason, "COOLDOWN");
    assert.equal(decideInvite({ ...b, history: [{ touchpoint: "RECEPTION", channel: "sms", at: d("2026-12-10T10:00:00Z"), outcome: "SENT" }] }).reason, "DUPLICATE_SAME_CHANNEL");
    assert.equal(decideInvite({ ...b, quiet: { startMin: 9 * 60, endMin: 11 * 60, tzOffsetMin: 0 } }).reason, "QUIET_HOURS");
    assert.equal(decideInvite({ ...b, history: [{ touchpoint: "RECEPTION", channel: "sms", at: d("2026-12-01T10:00:00Z"), outcome: "EXPIRED" }] }).reason, "OK");
    assert.equal(decideInvite({ ...b, history: [{ touchpoint: "RECEPTION", channel: "sms", at: d("2026-10-01T10:00:00Z"), outcome: "EXPIRED" }, { touchpoint: "RECEPTION", channel: "sms", at: d("2026-10-20T10:00:00Z"), outcome: "EXPIRED" }, { touchpoint: "RECEPTION", channel: "sms", at: d("2026-11-10T10:00:00Z"), outcome: "EXPIRED" }] }).reason, "MAX_ATTEMPTS");
  });
});

describe("branded portal", () => {
  const row: PortalRow = { slug: "al-noor", status: "PUBLISHED", displayName: "Al Noor", primaryColor: "#0F766E", logoAssetPath: "/a/logo.png", poweredBy: true, services: [{ name: "Consultation", priceMinor: 30000, currency: "EGP" }, { name: "Check", priceMinor: null, currency: "EGP" }], hours: "9-5", directions: "x", publicContact: "+20000", allowedWidgetOrigins: ["https://alnoor.example"], internalNotes: "secret", patientCount: 900 };
  it("slugs: format, reserved and double hyphen", () => {
    assert.equal(validateSlug("al-noor").ok, true);
    assert.deepEqual(validateSlug("Admin"), { ok: false, reason: "FORMAT" });
    assert.deepEqual(validateSlug("admin"), { ok: false, reason: "RESERVED" });
    assert.deepEqual(validateSlug("a--b"), { ok: false, reason: "DOUBLE_HYPHEN" });
    assert.deepEqual(validateSlug("a"), { ok: false, reason: "FORMAT" });
  });
  it("public projection is an allow-list and exists only when published; drafts are noindex", () => {
    const p = publicProjection(row)!;
    assert.ok(p && !("internalNotes" in p) && !("patientCount" in p) && !("allowedWidgetOrigins" in p));
    assert.equal(publicProjection({ ...row, status: "DRAFT" }), null);
    assert.equal(publicProjection({ ...row, status: "UNPUBLISHED" }), null);
    assert.equal(robotsFor("DRAFT"), "noindex,nofollow");
    assert.equal(robotsFor("PUBLISHED"), "index,follow");
  });
  it("low-contrast brand colour falls back to the default", () => {
    assert.ok(contrastWithWhite("#0F766E") >= 4.5);
    assert.ok(contrastWithWhite("#FFFF00") < 4.5);
    assert.equal(((publicProjection({ ...row, primaryColor: "#FFFF00" })!.brand) as { primaryColor: string }).primaryColor, "#4338CA");
  });
  it("return URLs: relative ok, registered https host ok, protocol-relative, javascript and foreign hosts fall back", () => {
    const hosts = ["alnoor.example"];
    assert.equal(safeReturnUrl("/visits", hosts), "/visits");
    assert.equal(safeReturnUrl("https://alnoor.example/x", hosts), "https://alnoor.example/x");
    for (const bad of ["//evil.example", "https://evil.example", "javascript:alert(1)", "http://alnoor.example", "/\\evil"]) assert.equal(safeReturnUrl(bad, hosts), "/", bad);
  });
  it("widget origins are exact matches", () => {
    assert.ok(widgetOriginAllowed("https://alnoor.example", row.allowedWidgetOrigins));
    assert.ok(!widgetOriginAllowed("https://alnoor.example.evil.test", row.allowedWidgetOrigins));
    assert.ok(!widgetOriginAllowed(undefined, row.allowedWidgetOrigins));
  });
  it("public QR carries slug, source and branch code only; deep links sanitise the path", () => {
    const u = new URL(publicQrUrl("https://kiorly.test", "al-noor", "poster", "CAI1"));
    assert.equal(u.pathname, "/p/al-noor");
    assert.deepEqual([...u.searchParams.keys()].sort(), ["b", "s"]);
    assert.equal(new URL(publicQrUrl("https://kiorly.test", "al-noor", "branch", "bad code!")).searchParams.has("b"), false);
    const l = deepLink("kiorly", "https://app.kiorly.test", "/visits/../x?y=1");
    assert.ok(!l.app.includes("?") && l.web.startsWith("https://app.kiorly.test/"));
  });
});
