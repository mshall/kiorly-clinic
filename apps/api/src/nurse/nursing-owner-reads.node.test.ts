import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { carePlanSequenceOf, carePlanSubjectOf, hasShiftOverlap } from "./nursing-owner-reads.contract";

/**
 * V21 (Nursing + Physio separation), W640. Hidden readers U1 to U4 of the W614 audit become typed owner reads, and a shrink-only guard keeps them gone.
 * Static plus fake-handle tests only: no database, no network, synthetic ids.
 */
const SRC = join(__dirname, "..");
const JSON_DIR = join(__dirname, "../../test");

describe("owner reads (fake handle)", () => {
  it("hasShiftOverlap asks for a BOOKED or IN_PROGRESS shift of that nurse, in that tenant, overlapping the half-open window", async () => {
    const calls: unknown[] = [];
    const db = { shiftBooking: { findFirst: async (a: unknown) => (calls.push(a), { id: "s1" }) } };
    const start = new Date("2026-01-01T10:00:00Z");
    const end = new Date("2026-01-01T11:00:00Z");
    assert.equal(await hasShiftOverlap(db as never, "t1", "n1", start, end), true);
    assert.deepEqual(calls[0], { where: { tenantId: "t1", nurseId: "n1", status: { in: ["BOOKED", "IN_PROGRESS"] }, startsAt: { lt: end }, endsAt: { gt: start } }, select: { id: true } });
    assert.equal(await hasShiftOverlap({ shiftBooking: { findFirst: async () => null } } as never, "t1", "n1", start, end), false);
  });

  it("carePlanSequenceOf returns the visit sequence by appointment, or null for a booking outside a care plan", async () => {
    const calls: unknown[] = [];
    const db = { carePlanVisit: { findUnique: async (a: unknown) => (calls.push(a), { sequence: 3 }) } };
    assert.equal(await carePlanSequenceOf(db as never, "a1"), 3);
    assert.deepEqual(calls[0], { where: { appointmentId: "a1" }, select: { sequence: true } });
    assert.equal(await carePlanSequenceOf({ carePlanVisit: { findUnique: async () => null } } as never, "a1"), null);
  });

  it("carePlanSubjectOf returns the patient id within the tenant, or null", async () => {
    const calls: unknown[] = [];
    const db = { carePlan: { findFirst: async (a: unknown) => (calls.push(a), { patientId: "p1" }) } };
    assert.deepEqual(await carePlanSubjectOf(db as never, "t1", "c1"), { patientId: "p1" });
    assert.deepEqual(calls[0], { where: { id: "c1", tenantId: "t1" }, select: { patientId: true } });
    assert.equal(await carePlanSubjectOf({ carePlan: { findFirst: async () => null } } as never, "t1", "c1"), null);
  });
});

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n === "dist") continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.ts$/.test(n) && !/\.(node\.test|integration\.test|test|spec)\.ts$/.test(n) && !n.endsWith(".d.ts")) out.push(p);
  }
  return out;
}
const rel = (p: string) => relative(SRC, p).split("\\").join("/");
const OWNER = (f: string) => f.startsWith("nurse/") || f.startsWith("clinical/physio");

const OWNED_DELEGATES = [
  "nurseRosterProfile", "carePlan", "carePlanVisit", "visitRecord", "doctorOrder", "medicationAdministration", "shiftBooking", "shiftOffer", "wound", "woundMeasurement",
  "visitRecordAmendment", "visitVerification", "nurseChecklistTemplate", "visitPhoto", "carePlanRequest", "labSampleCollection", "labSampleTube", "nursingAssessment", "nursingCareTask",
  "verticalHold", "verticalFormSubmission", "verticalPlanAcceptance",
  "physioReferral", "physioAssessment", "physioTreatmentPlan", "physioProgressNote", "physioOutcomeMeasure", "physioHepLink", "physioOutcomeScore", "physioOutcomeInvite", "physioAuthorisation",
];

describe("V21 guard: no Nursing or Physio table is touched outside its owner", () => {
  const files = walk(SRC);
  const delegateRe = new RegExp(`\\.(${OWNED_DELEGATES.join("|")})\\s*\\.\\s*[a-zA-Z]+\\s*\\(`);

  it("only nurse/ and clinical/physio* use the 31 owned Prisma delegates (U1 to U4 stay on the typed owner reads)", () => {
    const hits: string[] = [];
    for (const f of files) {
      const r = rel(f);
      if (OWNER(r)) continue;
      read(f).split("\n").forEach((l, i) => { if (delegateRe.test(l)) hits.push(`${r}:${i + 1}`); });
    }
    assert.deepEqual(hits, [], `non-owner code reads or writes an owned table; call a function from nurse/nursing-owner-reads.contract.ts instead:\n${hits.join("\n")}`);
  });

  it("shrink-only ratchet: Marketplace-tree imports inside nurse/ (U5) never grow and stale entries are removed", () => {
    const allow = JSON.parse(readFileSync(join(JSON_DIR, "nurse-marketplace-imports.json"), "utf8")) as { ceiling: number; files: Record<string, number> };
    const importRe = /^\s*import\b[^;]*?from\s+["']\.\.\/marketplace\//gm;
    const actual: Record<string, number> = {};
    for (const f of files) {
      const r = rel(f);
      if (!r.startsWith("nurse/")) continue;
      const n = (read(f).match(importRe) ?? []).length;
      if (n) actual[r] = n;
    }
    const total = Object.values(actual).reduce((a, b) => a + b, 0);
    console.log(`nurse/ imports of ../marketplace/: ${total} in ${Object.keys(actual).length} files (ceiling ${allow.ceiling}, PR plan P2 ports retire them)`);
    for (const [f, n] of Object.entries(actual)) assert.ok((allow.files[f] ?? 0) >= n, `new Marketplace import in ${f}: ${n} > allowed ${allow.files[f] ?? 0}. Use an owner port, not the in-process import.`);
    for (const [f, n] of Object.entries(allow.files)) assert.ok((actual[f] ?? 0) <= n && (actual[f] ?? 0) > 0, `stale allowlist row ${f} (now ${actual[f] ?? 0}); lower or remove it in the PR that removed the import`);
    assert.ok(total <= allow.ceiling, `total ${total} above ceiling ${allow.ceiling}`);
    assert.ok(allow.ceiling === Object.values(allow.files).reduce((a, b) => a + b, 0), "ceiling must equal the sum of the rows");
  });
});

function read(p: string): string { return readFileSync(p, "utf8"); }
