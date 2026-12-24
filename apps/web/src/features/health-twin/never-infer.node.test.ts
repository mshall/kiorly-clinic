/* G01 guard (S17: never infer a diagnosis, never display an unverified healthy state) for the Clinic web adapter. Pure, synthetic data. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import type { PatientHealthSnapshot } from "@kiorly/health-twin/contracts";
import { applyMarks, type TwinMark } from "./marks";

const empty = { tenantId: "t1", patientId: "p1", findings: [], links: [] } as unknown as PatientHealthSnapshot;
const mark = (status: TwinMark["status"], anatomyId: string): TwinMark => ({
  recordType: "active-problem", recordId: `r-${anatomyId}`, sourceSystem: "Kiorly Clinic", effectiveAt: "2026-01-05T00:00:00Z", recordedAt: "2026-01-05T00:00:00Z",
  title: "Synthetic problem", status, anatomy: [{ anatomyId, confirmedBy: "clinician" }],
});

test("no authorized mark means no finding and no link: an unmarked structure is never shown as healthy", () => {
  const out = applyMarks(empty, [], new Set(["organ.liver", "organ.heart"]), "en");
  assert.deepEqual(out.findings, []);
  assert.deepEqual(out.links, []);
});

test("only the structure a record points to is touched, and only with the status the record carries", () => {
  const out = applyMarks(empty, [mark("attention", "organ.liver")], new Set(["organ.liver", "organ.heart"]), "en");
  assert.deepEqual(out.links.map((l) => l.anatomyId), ["organ.liver"]);
  assert.ok(out.links.every((l) => l.status === "attention"));
});

test("every link and finding carries a source-stated status and a human or source-code mapping, never an inferred one", () => {
  const marks = [mark("attention", "organ.liver"), mark("historical", "organ.heart"), mark("not_assessed", "organ.kidney")];
  const out = applyMarks(empty, marks, new Set(["organ.liver", "organ.heart", "organ.kidney"]), "ar");
  assert.equal(out.links.length, 3);
  for (const l of out.links) {
    assert.ok(["attention", "historical", "not_assessed"].includes(l.status), String(l.status));
    assert.ok(["clinician", "source-code"].includes(l.mapping.method), String(l.mapping.method));
  }
  for (const f of out.findings) assert.ok(["attention", "historical", "not_assessed"].includes(f.status), String(f.status));
});

test("the adapter source never says healthy, normal or diagnosis", () => {
  const dir = new URL("./", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => /\.tsx?$/.test(n) && !/\.test\.ts$/.test(n))) {
    const src = readFileSync(new URL(f, dir), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
    const hits = src.match(/\b(healthy|normal|diagnos\w*)\b/gi) ?? [];
    assert.deepEqual(hits, [], `${f} must not name ${hits.join(", ")}`);
  }
});
