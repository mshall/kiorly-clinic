import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { findHostCalendarFixtures, findUnanchoredSlotWindows } from "./time-fixture-guard";

const SRC = join(__dirname, "..");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return n === "node_modules" ? [] : statSync(p).isDirectory() ? walk(p) : p.endsWith(".integration.test.ts") ? [p] : []; });

describe("time-of-day guard for slot fixtures (W183)", () => {
  it("flags a window that starts at the wall clock", () => {
    const bad = `await slots.getSlots({ tenantId, from: new Date(), to: new Date(Date.now() + 10 * DAY) });\nconst x = getSlots; const from = new Date(Date.now() + 3_600_000);`;
    assert.equal(findUnanchoredSlotWindows(bad).length, 2);
  });
  it("accepts a clinic-local anchor, an explicit instant, and files that never touch slots", () => {
    assert.equal(findUnanchoredSlotWindows(`getSlots({ ...clinicDayWindow(1, 5) }); const from = clinicMidnight(2);`).length, 0);
    assert.equal(findUnanchoredSlotWindows(`getSlots({}); const from = DateTime.now().setZone(z).plus({ days: 1 }).startOf("day").toJSDate();`).length, 0);
    assert.equal(findUnanchoredSlotWindows(`getSlots({ from: new Date("2026-07-06T00:00:00Z") })`).length, 0);
    assert.equal(findUnanchoredSlotWindows(`const from = new Date(); doSomethingElse(from);`).length, 0);
  });

  it("no integration test builds a slot window from the wall clock (allowlist only shrinks)", () => {
    const allow = (JSON.parse(readFileSync(join(__dirname, "time-fixture-allowlist.json"), "utf8")) as { files: Record<string, number> }).files;
    const actual: Record<string, number> = {};
    for (const f of walk(SRC)) {
      const n = findUnanchoredSlotWindows(readFileSync(f, "utf8")).length;
      if (n) actual[relative(SRC, f)] = n;
    }
    assert.deepEqual(actual, allow, "anchor the fixture (clinicMidnight/clinicDayWindow); the allowlist may only shrink, never gain an entry or a count");
  });

  it("flags host-calendar reads in e2e fixtures and accepts the clinic-local helpers", () => {
    assert.equal(findHostCalendarFixtures(`const noon = new Date(); noon.setHours(12, 0, 0, 0);\nconst d = new Date().toISOString().slice(0, 10);\nconst x = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);`).length, 3);
    assert.equal(findHostCalendarFixtures(`const noon = clinicLocalInstant(12, 0);\nconst d = clinicLocalDate(1);\nconst at = new Date(Date.now() + 5 * 60_000);`).length, 0);
  });

  it("no e2e fixture reads the test host's calendar (allowlist only shrinks)", () => {
    const E2E = join(SRC, "../../web/e2e");
    const allow = (JSON.parse(readFileSync(join(__dirname, "time-fixture-e2e-allowlist.json"), "utf8")) as { files: Record<string, number> }).files;
    const walkTs = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? (n === "screenshots" || n.endsWith("-snapshots") ? [] : walkTs(p)) : p.endsWith(".ts") && !p.endsWith("support/clinic-clock.ts") ? [p] : []; }); // the helper itself reads the calendar on purpose
    const actual: Record<string, number> = {};
    for (const f of walkTs(E2E)) {
      const n = findHostCalendarFixtures(readFileSync(f, "utf8")).length;
      if (n) actual[relative(E2E, f)] = n;
    }
    assert.deepEqual(actual, allow, "build the instant from the clinic's calendar (clinicLocalInstant / clinicLocalDate in e2e/support/clinic-clock); the allowlist may only shrink");
  });
});
