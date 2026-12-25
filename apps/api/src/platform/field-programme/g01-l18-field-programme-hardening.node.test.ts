/* G01 lane L18 (S30 prohibition rows): hardening of the field-programme guards. Synthetic values only; no customer contact, no field data.
   Defects found by probing the existing guards (each test below failed before the fix):
   - a start or as-of value that is not an ISO-8601 instant ("1", "Jan 5", "12/31/2027") was parsed by the platform date parser into an invented, machine-dependent time;
   - a link to a look-alike host of the documentation domains, a userinfo link, a scheme-less link and a bare domain passed the no-link rule;
   - contact and send fields passed when the key was spelled with a prefix, suffix, case or separator (for example emailAddress, phone_number, send_time). */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { validateOutreachTemplate } from "./outreach-template-guard";
import { cohortMaturity, observedDays, validateObservationRecord, windowState, type ValidationWindow, type WindowDecision } from "./programme-clock";

const root = join(__dirname, "..", "..", "..", "..", "..");
const at = (iso: string) => new Date(iso);
const good = { kind: "INTERVIEW_GUIDE", status: "DRAFT_NOT_SENT", contactsCustomers: false, title: "Synthetic guide", questions: ["Which task took longest this week?"] };

describe("elapsed time: only an ISO-8601 instant counts as a recorded timestamp", () => {
  const asOf = at("2027-04-01T00:00:00Z");
  for (const bad of ["1", "5", "2027", "Jan 5", "soon 5", "12/31/2027", "March 3 2027", "2027-01-31 10:00", "2027-02-30T00:00:00Z", "2027-13-01T00:00:00Z", "2027-01-31T25:00:00Z"]) {
    it(`observedDays refuses ${JSON.stringify(bad)}`, () => assert.equal(observedDays(bad, asOf), null));
  }
  it("accepts an instant with Z or an explicit offset, and a plain date as midnight UTC", () => {
    assert.equal(observedDays("2027-01-31T00:00:00Z", asOf), 60);
    assert.equal(observedDays("2027-01-31T02:00:00+02:00", asOf), 60);
    assert.equal(observedDays("2027-01-31", asOf), 60);
    assert.equal(observedDays("2027-01-31T00:00:00.000Z", asOf), 60);
  });
  it("a timestamp without a zone is refused (it would depend on the machine clock zone)", () => assert.equal(observedDays("2027-01-31T00:00:00", asOf), null));
  it("a stored record whose start is not an ISO instant is rejected, not reproduced", () => {
    assert.equal(validateObservationRecord({ startedAtUtc: "5", asOfUtc: "2027-04-01T00:00:00Z", elapsedDays: 1000 }).length, 1);
    assert.equal(validateObservationRecord({ startedAtUtc: "2027-01-31T00:00:00Z", asOfUtc: "Jan 5", elapsedDays: 60 }).length, 1);
  });
  it("cohort maturity cannot be reached from a non-ISO start", () => assert.equal(cohortMaturity("5", 90, asOf).horizonReached, false));
  it("a window whose start is not an ISO instant is refused", () => {
    const w: ValidationWindow = { id: "SYNTH", startsAtUtc: "1", plannedDays: 15 };
    assert.throws(() => windowState(w, null, asOf));
  });
  it("a decision dated in a non-ISO form never approves", () => {
    const w: ValidationWindow = { id: "SYNTH", startsAtUtc: "2027-01-01T00:00:00Z", plannedDays: 15 };
    const d: WindowDecision = { outcome: "APPROVED", decidedBy: "synthetic-reviewer", decidedAtUtc: "Jan 5 2027", evidenceRef: "SYNTH-1" };
    assert.equal(windowState(w, d, asOf), "ELAPSED_AWAITING_REVIEW");
  });
  it("a decision with an outcome other than APPROVED or REJECTED never approves or rejects", () => {
    const w: ValidationWindow = { id: "SYNTH", startsAtUtc: "2027-01-01T00:00:00Z", plannedDays: 15 };
    const d = { outcome: "PENDING", decidedBy: "synthetic-reviewer", decidedAtUtc: "2027-01-10T00:00:00Z", evidenceRef: "SYNTH-1" } as unknown as WindowDecision;
    assert.equal(windowState(w, d, asOf), "ELAPSED_AWAITING_REVIEW");
  });
});

describe("outreach templates: no link of any form, no contact or send field under any spelling", () => {
  const withIntro = (intro: string) => ({ ...good, intro });
  for (const link of ["see https://example.com.evil.net/x", "see http://example.org@evil.net/x", "see https://evil.example.com.net", "open www.survey-vendor.net/run", "use bit.ly/abc123", "visit survey-vendor.net/run", "see HTTPS://EVIL.NET", "go to www.survey.zzqx/run"]) {
    it(`rejects ${JSON.stringify(link)}`, () => assert.ok(validateOutreachTemplate(withIntro(link)).length >= 1));
  }
  it("still allows the documentation domains and ordinary prose with dots", () => {
    assert.deepEqual(validateOutreachTemplate(withIntro("a reserved sample: https://example.com/page and https://example.org")), []);
    assert.deepEqual(validateOutreachTemplate(withIntro("It took 2.5 hours, i.e. a long task. e.g. weekly review.")), []);
    assert.deepEqual(validateOutreachTemplate(withIntro("Version 1.2.3 of the checklist, section 4.1.")), []);
  });
  for (const key of ["emailAddress", "email_address", "phoneNumber", "phone_number", "mobile", "recipientList", "recipient_ids", "send_time", "sendTime", "scheduled_at", "customer_id", "customerRef", "tenant_id", "clinicId", "patient_id", "contactEmail", "webhook_url", "channelName", "whatsappNumber", "smsTo", "Cc", "BCC"]) {
    it(`rejects a field named ${key}`, () => assert.ok(validateOutreachTemplate({ ...good, [key]: "x" }).length >= 1));
  }
  it("rejects such a field nested inside an array of objects", () => assert.ok(validateOutreachTemplate({ ...good, sections: [{ title: "a", emailAddress: "x" }] }).length >= 1));
  it("does not reject ordinary content fields", () => {
    assert.deepEqual(validateOutreachTemplate({ ...good, purpose: "learn", sections: [{ title: "Task", prompts: ["first", "second"], notes: "none" }] }), []);
  });
});

describe("recorded programme material is validated when it exists (consumer of the clock and template guards)", () => {
  const dir = join(root, "_docs", "field-programme");
  const list = (sub: string) => (existsSync(join(dir, sub)) ? readdirSync(join(dir, sub)).filter((f) => f.endsWith(".json")) : []);
  it("the first real draft templates exist and pass the guard", () => {
    const found = list("templates");
    assert.ok(found.some((f) => /interview/.test(f)) && found.some((f) => /decision/.test(f)), "an interview guide and a decision template must exist");
    for (const f of found) assert.deepEqual(validateOutreachTemplate(JSON.parse(readFileSync(join(dir, "templates", f), "utf8"))), [], f);
  });
  it("every recorded observation under records/ states elapsed time only if its timestamps reproduce it", () => {
    for (const f of list("records")) {
      const rec = JSON.parse(readFileSync(join(dir, "records", f), "utf8"));
      assert.deepEqual(validateObservationRecord(rec), [], f);
    }
  });
});
