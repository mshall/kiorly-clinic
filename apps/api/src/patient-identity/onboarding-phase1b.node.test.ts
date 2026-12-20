import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertInviteMessageSafe, chainFrom, DEFAULT_INVITE_TEMPLATES, INVITE_CHANNELS, renderInviteText, validateInviteTemplateBody } from "./invite-templates";
import { computeOnboardingAnalytics, percentile, rate, type EventGroup } from "./onboarding-analytics";
import { resolveRange } from "./onboarding-analytics.service";
import { inviteIndexKey, maskEmail, reminderIntervalMs } from "./registration-invites.service";
import { actorMay, linkStatus, validateDelegation } from "./relationship-policy";
import { submissionCorrected } from "./registration-submissions.service";

const LINK = "https://app.example/register/kxrg1.abc.def";

describe("invite templates: only the clinic name and the secure link", () => {
  it("every default template passes its own rules and renders without anything else", () => {
    for (const [kind, byChannel] of Object.entries(DEFAULT_INVITE_TEMPLATES)) {
      for (const ch of INVITE_CHANNELS) {
        for (const text of [byChannel[ch].bodyEn, byChannel[ch].bodyAr]) {
          assert.deepEqual(validateInviteTemplateBody(text, { requireLink: kind !== "completed" }), [], `${kind}/${ch}`);
          const msg = renderInviteText(text, { clinic: "Nile Clinic", link: kind === "completed" ? undefined : LINK });
          assert.doesNotThrow(() => assertInviteMessageSafe(msg, { clinic: "Nile Clinic", link: kind === "completed" ? undefined : LINK }));
          assert.ok(!msg.includes("{{"));
        }
      }
    }
  });
  it("refuses medical, document, demographic wording and unknown placeholders", () => {
    assert.ok(validateInviteTemplateBody("{{clinic}}: your lab result is ready {{link}}").includes("FORBIDDEN_CONTENT"));
    assert.ok(validateInviteTemplateBody("{{clinic}}: send your passport {{link}}").includes("FORBIDDEN_CONTENT"));
    assert.ok(validateInviteTemplateBody("{{clinic}}: أرسل الرقم القومي {{link}}").includes("FORBIDDEN_CONTENT"));
    assert.ok(validateInviteTemplateBody("Hello {{name}} {{link}}").includes("UNKNOWN_PLACEHOLDER"));
    assert.ok(validateInviteTemplateBody("{{clinic}} welcome").includes("MISSING_LINK"));
    assert.ok(validateInviteTemplateBody("").includes("EMPTY"));
  });
  it("the rendered-message guard catches digits, emails and forbidden words smuggled in", () => {
    assert.throws(() => assertInviteMessageSafe(`Nile Clinic 01001234567 ${LINK}`, { clinic: "Nile Clinic", link: LINK }), /UNSAFE/);
    assert.throws(() => assertInviteMessageSafe(`Nile Clinic a@b.com ${LINK}`, { clinic: "Nile Clinic", link: LINK }), /UNSAFE/);
    assert.throws(() => assertInviteMessageSafe(`Nile Clinic diagnosis ${LINK}`, { clinic: "Nile Clinic", link: LINK }), /UNSAFE/);
  });
  it("the fallback chain is WhatsApp, SMS, email and starts where staff chose", () => {
    assert.deepEqual(chainFrom("WHATSAPP"), ["WHATSAPP", "SMS", "EMAIL"]);
    assert.deepEqual(chainFrom("SMS"), ["SMS", "EMAIL"]);
    assert.deepEqual(chainFrom("EMAIL"), ["EMAIL"]);
  });
  it("contact index key falls back gracefully and masks hide the address", () => {
    assert.equal(inviteIndexKey({ PATIENT_INVITE_INDEX_KEY: "x".repeat(20) } as NodeJS.ProcessEnv, "s"), "x".repeat(20));
    assert.match(inviteIndexKey({} as NodeJS.ProcessEnv, "signing-secret-123456")!, /^[0-9a-f]{64}$/);
    assert.equal(inviteIndexKey({ PATIENT_INVITE_INDEX_KEY: "short" } as NodeJS.ProcessEnv, null), null);
    assert.equal(maskEmail("Sara.Adel@Example.com"), "s***@example.com");
    assert.equal(reminderIntervalMs({ PATIENT_INVITE_REMINDER_HOURS: "6" } as NodeJS.ProcessEnv), 6 * 3_600_000);
    assert.equal(reminderIntervalMs({ PATIENT_INVITE_REMINDER_HOURS: "999" } as NodeJS.ProcessEnv), 24 * 3_600_000);
  });
});

const g = (o: Partial<EventGroup>): EventGroup => ({ clinicId: "c1", channel: "MANUAL", stage: "COMPLETED", created: true, origin: "STANDALONE", matchOutcome: null, corrected: null, duplicateConfirmed: null, count: 1, ...o });

describe("onboarding analytics (pure)", () => {
  it("percentiles use nearest rank and rates are null without a denominator", () => {
    assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50), 5);
    assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95), 10);
    assert.equal(percentile([], 50), null);
    assert.equal(rate(0, 0), null);
    assert.equal(rate(1, 3), 0.3333);
  });
  it("computes every metric from grouped counts and never returns an estimate", () => {
    const a = computeOnboardingAnalytics({
      groups: [
        g({ channel: "MANUAL", stage: "STARTED", count: 10 }), g({ channel: "MANUAL", count: 8, matchOutcome: "NO_MATCH", corrected: false }),
        g({ channel: "MANUAL", count: 2, created: false, matchOutcome: "POSSIBLE_MATCH", duplicateConfirmed: true }),
        g({ channel: "QR", stage: "STARTED", count: 4 }), g({ channel: "QR", created: false, count: 3 }), g({ channel: "QR", stage: "ABANDONED", count: 1 }),
        g({ channel: "IMPORT", count: 50, origin: "STANDALONE" }), g({ channel: "IMPORT", count: 5, created: false, duplicateConfirmed: true }), g({ channel: "IMPORT", stage: "FAILED", count: 5, created: false }),
        g({ channel: "MARKETPLACE", count: 6, origin: "KIORLY", matchOutcome: "NO_MATCH" }), g({ channel: "ID_SCAN", count: 4, corrected: true, matchOutcome: "NO_MATCH" }), g({ channel: "ID_SCAN", count: 4, corrected: false, matchOutcome: "NO_MATCH" }),
      ],
      durationsMs: [1000, 2000, 3000, 4000, 100000], invites: { created: 10, sent: 9, delivered: 8, opened: 5, completed: 4, expired: 3, failed: 1 }, clinicNames: { c1: "Main" },
    });
    assert.equal(a.registrations, 8 + 50 + 6 + 8);
    assert.equal(a.qr.completionRate, 0.75);
    assert.equal(a.whatsapp.conversionRate, 0.4);
    assert.equal(a.duration.p50Ms, 3000);
    assert.equal(a.duration.p95Ms, 100000);
    assert.equal(a.import.successRate, rate(55, 60));
    assert.equal(a.duplicateDetection.flagged, 2);
    assert.equal(a.duplicateDetection.confirmedRate, 1);
    assert.equal(a.correction.evaluated, 16);
    assert.equal(a.correction.corrected, 4);
    assert.equal(a.origin.kiorly, 6);
    assert.equal(a.byBranch[0]!.name, "Main");
    assert.equal(JSON.stringify(a).match(/@|\+20|\b\d{11,}\b/), null, "no identifiers in the result");
  });
  it("empty data gives nulls, not zeros", () => {
    const a = computeOnboardingAnalytics({ groups: [], durationsMs: [], invites: { created: 0, sent: 0, delivered: 0, opened: 0, completed: 0, expired: 0, failed: 0 }, clinicNames: {} });
    assert.equal(a.completionRate, null); assert.equal(a.duration.p50Ms, null); assert.equal(a.whatsapp.conversionRate, null); assert.equal(a.duplicateDetection.rate, null);
  });
  it("date ranges are UTC days, bounded and validated", () => {
    const r = resolveRange("2027-03-01", "2027-03-31");
    assert.equal(r.from.toISOString(), "2027-03-01T00:00:00.000Z");
    assert.equal(r.to.toISOString(), "2027-04-01T00:00:00.000Z");
    assert.throws(() => resolveRange("2027-03-31", "2027-03-01"));
    assert.throws(() => resolveRange("2027-02-30", "2027-03-01"));
    assert.throws(() => resolveRange("2025-01-01", "2027-03-01"), /RANGE_TOO_LONG|At most/);
    assert.equal(resolveRange(undefined, "2027-03-30").fromDay, "2027-03-01");
  });
  it("a correction means staff changed what the patient typed", () => {
    const f = { nameEn: "Mona Hassan", phone: "01001234567", nationalId: "29001011234567" };
    assert.equal(submissionCorrected(f, { firstNameEn: "mona", lastNameEn: "hassan", phone: "+201001234567", nationalId: "29001011234567" }), false);
    assert.equal(submissionCorrected(f, { firstNameEn: "Mona", lastNameEn: "Hasan", phone: "+201001234567" }), true);
    assert.equal(submissionCorrected(f, { firstNameEn: "Mona", lastNameEn: "Hassan", phone: "+201001234568" }), true);
  });
});

describe("delegation policy", () => {
  const now = new Date("2027-03-16T10:00:00Z");
  const base = { now, country: "EG", actorDob: "1985-01-01", startsAt: undefined, endsAt: undefined };
  it("guardian roles need a minor patient with a known date of birth; the actor must be an adult", () => {
    assert.deepEqual(validateDelegation({ ...base, roles: ["LEGAL_GUARDIAN"], grants: [{ scope: "BOOK_APPOINTMENTS" }], patientDob: "2015-05-05" }), []);
    assert.ok(validateDelegation({ ...base, roles: ["PARENT"], grants: [{ scope: "BOOK_APPOINTMENTS" }], patientDob: "1990-05-05" }).includes("GUARDIAN_REQUIRES_MINOR"));
    assert.ok(validateDelegation({ ...base, roles: ["PARENT"], grants: [{ scope: "BOOK_APPOINTMENTS" }], patientDob: null }).includes("GUARDIAN_DOB_UNKNOWN"));
    assert.ok(validateDelegation({ ...base, roles: ["CAREGIVER"], grants: [{ scope: "VIEW_RECORDS" }], patientDob: "1950-01-01", actorDob: "2012-01-01" }).includes("ACTOR_MUST_BE_ADULT"));
    assert.deepEqual(validateDelegation({ ...base, roles: ["EMERGENCY_CONTACT"], grants: [{ scope: "CONTACT_IN_EMERGENCY" }], patientDob: "1950-01-01" }), []);
  });
  it("grants are explicit and a past expiry is refused", () => {
    assert.ok(validateDelegation({ ...base, roles: ["CAREGIVER"], grants: [], patientDob: null }).includes("GRANTS_REQUIRED"));
    assert.ok(validateDelegation({ ...base, roles: ["CAREGIVER"], grants: [{ scope: "PAY", expiresAt: "2027-01-01T00:00:00Z" }], patientDob: null }).includes("EXPIRY_IN_PAST"));
    assert.ok(validateDelegation({ ...base, roles: ["CAREGIVER"], grants: [{ scope: "NOPE" }], patientDob: null }).includes("SCOPE_INVALID"));
  });
  it("actorMay honours expiry, revocation and the pair; nothing is implied", () => {
    const link = (o: object) => ({ fromPatientId: "mom", toPatientId: "kid", roles: ["LEGAL_GUARDIAN"], grantsJson: [{ scope: "BOOK_APPOINTMENTS" }, { scope: "COLLECT_PRESCRIPTION", expiresAt: "2027-03-17T00:00:00Z" }], startsAt: null, endsAt: null, revokedAt: null, ...o });
    assert.equal(actorMay([link({})], "mom", "kid", "BOOK_APPOINTMENTS", now).allowed, true);
    assert.equal(actorMay([link({})], "mom", "kid", "VIEW_RECORDS", now).code, "SCOPE_NOT_GRANTED");
    assert.equal(actorMay([link({})], "mom", "kid", "COLLECT_PRESCRIPTION", new Date("2027-03-18T00:00:00Z")).code, "SCOPE_EXPIRED");
    assert.equal(actorMay([link({ revokedAt: new Date("2027-03-01") })], "mom", "kid", "BOOK_APPOINTMENTS", now).allowed, false);
    assert.equal(actorMay([link({})], "aunt", "kid", "BOOK_APPOINTMENTS", now).code, "NO_RELATIONSHIP");
    assert.equal(linkStatus(link({ endsAt: new Date("2027-03-01") }) as never, now), "ENDED");
  });
});
