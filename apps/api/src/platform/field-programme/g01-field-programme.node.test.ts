/* G01 field-programme lane, three prohibitions of the 90-day validation programme (synthetic dates and templates only, no customer contact, no field data):
   calendar periods never grant approval, elapsed time is never invented, interview and decision templates are prepared without contacting customers.
   Evidence: FIXTURE_TESTED. No real template exists in the repo yet; the template guard runs over `_docs/field-programme/templates/` when it appears and over synthetic fixtures today. */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { validateOutreachTemplate, scanFieldProgrammeSource } from "./outreach-template-guard";
import { cohortMaturity, observedDays, validateObservationRecord, windowState, type ValidationWindow, type WindowDecision } from "./programme-clock";

const root = join(__dirname, "..", "..", "..", "..", "..");
const win: ValidationWindow = { id: "SYNTH-W1", startsAtUtc: "2027-01-01T00:00:00Z", plannedDays: 15 };
const at = (iso: string) => new Date(iso);
const decision = (over: Partial<WindowDecision> = {}): WindowDecision => ({ outcome: "APPROVED", decidedBy: "synthetic-reviewer", decidedAtUtc: "2027-01-14T00:00:00Z", evidenceRef: "SYNTH-EVIDENCE-1", ...over });

describe("calendar periods never grant automatic approval", () => {
  it("time alone, however long, never reaches APPROVED or REJECTED", () => {
    for (const d of ["2027-01-02", "2027-01-16", "2027-04-01", "2030-01-01", "2099-12-31"]) {
      assert.ok(["OPEN", "ELAPSED_AWAITING_REVIEW"].includes(windowState(win, null, at(`${d}T00:00:00Z`))), d);
    }
    assert.equal(windowState(win, null, at("2027-01-16T00:00:00Z")), "ELAPSED_AWAITING_REVIEW");
    assert.equal(windowState(win, null, at("2026-12-31T00:00:00Z")), "NOT_STARTED");
    assert.equal(windowState(win, null, at("2027-01-05T00:00:00Z")), "OPEN");
  });

  it("only a complete recorded decision inside the window's life approves; every incomplete decision leaves it awaiting review", () => {
    const now = at("2027-02-01T00:00:00Z");
    assert.equal(windowState(win, decision(), now), "APPROVED");
    assert.equal(windowState(win, decision({ outcome: "REJECTED" }), now), "REJECTED");
    for (const [label, d] of [
      ["no approver", decision({ decidedBy: "" })],
      ["no evidence", decision({ evidenceRef: "  " })],
      ["unparseable date", decision({ decidedAtUtc: "soon" })],
      ["decided before the window started", decision({ decidedAtUtc: "2026-12-01T00:00:00Z" })],
      ["decided in the future", decision({ decidedAtUtc: "2027-03-01T00:00:00Z" })],
    ] as const) assert.equal(windowState(win, d, now), "ELAPSED_AWAITING_REVIEW", label);
  });

  it("a window without a recorded start or a positive planned length is refused, not defaulted", () => {
    assert.throws(() => windowState({ ...win, startsAtUtc: "" }, null, at("2027-01-05T00:00:00Z")));
    assert.throws(() => windowState({ ...win, plannedDays: 0 }, null, at("2027-01-05T00:00:00Z")));
  });

  it("negative control: a naive clock that approves at the end of the window would be caught", () => {
    const naive = (w: ValidationWindow, now: Date) => (now.getTime() >= Date.parse(w.startsAtUtc) + w.plannedDays * 86_400_000 ? "APPROVED" : "OPEN");
    assert.equal(naive(win, at("2027-02-01T00:00:00Z")), "APPROVED");
    assert.notEqual(windowState(win, null, at("2027-02-01T00:00:00Z")), "APPROVED");
  });
});

describe("elapsed time is never invented", () => {
  it("observed days come only from a recorded start and an explicit as-of instant", () => {
    assert.equal(observedDays("2027-01-31T00:00:00Z", at("2027-04-01T00:00:00Z")), 60);
    assert.equal(observedDays(null, at("2027-04-01T00:00:00Z")), null);
    assert.equal(observedDays(undefined, at("2027-04-01T00:00:00Z")), null);
    assert.equal(observedDays("not a date", at("2027-04-01T00:00:00Z")), null);
    assert.equal(observedDays("2027-05-01T00:00:00Z", at("2027-04-01T00:00:00Z")), null, "a start in the future is not negative time");
  });

  it("a provider starting on day 31 has 60 observed days on day 90 and cannot supply a 90-day observation; a three-month trial needs longer", () => {
    const programmeStart = Date.parse("2027-01-01T00:00:00Z");
    const day = (n: number) => new Date(programmeStart + n * 86_400_000).toISOString();
    const m = cohortMaturity(day(30), 90, at(day(90)));
    assert.equal(m.observedDays, 60);
    assert.equal(m.horizonReached, false);
    assert.equal(m.remainingDays, 30);
    assert.equal(cohortMaturity(day(30), 90, at(day(120))).horizonReached, true);
    assert.equal(cohortMaturity(day(0), 90 + 30, at(day(90))).horizonReached, false, "observation horizon extends past the trial");
    assert.deepEqual(cohortMaturity(null, 90, at(day(90))), { observedDays: null, horizonDays: 90, horizonReached: false, remainingDays: null });
  });

  it("a stored record may state elapsed days only if its own timestamps reproduce them", () => {
    assert.deepEqual(validateObservationRecord({ startedAtUtc: "2027-01-01T00:00:00Z", asOfUtc: "2027-01-11T00:00:00Z", elapsedDays: 10 }), []);
    assert.equal(validateObservationRecord({ startedAtUtc: "2027-01-01T00:00:00Z", asOfUtc: "2027-01-11T00:00:00Z", elapsedDays: 90 }).length, 1);
    assert.equal(validateObservationRecord({ elapsedDays: 90 }).length, 1);
    assert.equal(validateObservationRecord({ startedAtUtc: "2027-01-01T00:00:00Z", observedDays: 5 }).length, 1);
    assert.deepEqual(validateObservationRecord({}), []);
  });

  it("the clock module never reads the system clock", () => {
    const src = readFileSync(join(__dirname, "programme-clock.ts"), "utf8").split("\n").filter((l) => !/^\s*(\/\*\*?|\*)/.test(l)).join("\n");
    assert.doesNotMatch(src, /Date\.now\s*\(|new Date\s*\(\s*\)/);
  });
});

describe("interviews and decision templates are prepared without contacting customers", () => {
  const good = { kind: "INTERVIEW_GUIDE", status: "DRAFT_NOT_SENT", contactsCustomers: false, title: "Synthetic interview guide", questions: ["What task took longest this week?", "What would you stop doing manually first?"] };

  it("a draft template with no recipient, channel, send time or contact detail passes", () => assert.deepEqual(validateOutreachTemplate(good), []));

  it("every contact or send field, contact detail, link, wrong status or missing no-contact flag is rejected", () => {
    const bad: Array<[string, object]> = [
      ["recipient list", { ...good, recipients: ["a"] }],
      ["channel", { ...good, channel: "whatsapp" }],
      ["send time", { ...good, sendAt: "2027-02-01T09:00:00Z" }],
      ["customer reference", { ...good, customerId: "c1" }],
      ["tenant reference nested", { ...good, sections: [{ tenantId: "t1" }] }],
      ["email in text", { ...good, intro: "write to someone@example.net" }],
      ["phone in text", { ...good, intro: "call +20 100 000 0000" }],
      ["link in a question", { ...good, questions: ["see https://survey.vendor.example/run"] }],
      ["status sent", { ...good, status: "SENT" }],
      ["contact flag true", { ...good, contactsCustomers: true }],
      ["flag missing", { kind: "DECISION_TEMPLATE", status: "DRAFT_NOT_SENT" }],
      ["unknown kind", { ...good, kind: "CAMPAIGN" }],
    ];
    for (const [label, t] of bad) assert.ok(validateOutreachTemplate(t as Record<string, unknown>).length >= 1, label);
  });

  it("every real template under _docs/field-programme/templates passes (none exist yet: this is the guard when they do)", () => {
    const dir = join(root, "_docs", "field-programme", "templates");
    const found = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
    for (const f of found) assert.deepEqual(validateOutreachTemplate(JSON.parse(readFileSync(join(dir, f), "utf8"))), [], f);
    const md = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")) : [];
    for (const f of md) assert.deepEqual(validateOutreachTemplate({ kind: "INTERVIEW_GUIDE", status: "DRAFT_NOT_SENT", contactsCustomers: false, body: readFileSync(join(dir, f), "utf8") }), [], f);
  });

  it("the field-programme folder has no outbound or data capability (no messaging, mail, HTTP, spawn, env or database)", () => {
    const dir = __dirname;
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !/\.test\.ts$/.test(f) && statSync(join(dir, f)).isFile());
    assert.ok(files.length >= 2);
    const v = files.flatMap((f) => scanFieldProgrammeSource(relative(root, join(dir, f)), readFileSync(join(dir, f), "utf8")));
    assert.deepEqual(v, []);
  });

  it("the source scanner flags a messaging import, a fetch call and a database client", () => {
    assert.equal(scanFieldProgrammeSource("x.ts", 'import { CommsOutbox } from "../comms-hub/outbox";').length, 1);
    assert.equal(scanFieldProgrammeSource("x.ts", 'await fetch("https://x.example/send");').length, 1);
    assert.equal(scanFieldProgrammeSource("x.ts", 'import { PrismaClient } from "@prisma/client";').length, 1);
    assert.equal(scanFieldProgrammeSource("x.ts", 'export const a = 1; // pure').length, 0);
  });
});
