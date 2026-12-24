import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

/**
 * G01 product-nursing, row "no continuous off-duty tracking" (prohibition guard).
 * Static guard, no database and no network. It fails when a new place that can store or stream a nurse's position appears:
 *  1. only the three audited models carry staff-position columns (plus the static clinic address),
 *  2. HomeVisitGeostamp rows are only written by the home-visit lifecycle service, one per lifecycle kind,
 *  3. no timer, scheduler or cron job in the nurse, home-visit, field-visit or mobile code touches coordinates,
 *  4. no route offers a track / ping / breadcrumb / position upload,
 *  5. the web apps read the position once per tap (`getCurrentPosition`), never `watchPosition` or periodic background sync.
 * Synthetic data only. A deliberate new location feature must update this allowlist in review.
 */
const API_ROOT = join(__dirname, "../..");
const SRC = join(API_ROOT, "src");
const WEB_SRC = join(API_ROOT, "../web/src");

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n === "dist") continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n) && !/\.(node\.test|integration\.test|test|spec)\.tsx?$/.test(n) && !n.endsWith(".d.ts")) out.push(p);
  }
  return out;
}
const read = (p: string) => readFileSync(p, "utf8");
const rel = (p: string) => relative(API_ROOT, p).split("\\").join("/");

describe("G01 nursing: no continuous off-duty tracking (prohibition guard)", () => {
  it("only the audited models carry position columns", () => {
    const schema = read(join(API_ROOT, "prisma/schema.prisma"));
    const found = new Map<string, string[]>();
    for (const m of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
      const cols = [...m[2]!.matchAll(/^\s+(\w+)\s+(?:Float|Decimal)\??/gm)].map((c) => c[1]!).filter((c) => /^(lat|lng|lon|latitude|longitude)$/i.test(c) || /[a-z](Lat|Lng|Lon|Latitude|Longitude)$/.test(c));
      if (cols.length) found.set(m[1]!, cols);
    }
    // HomeVisitGeostamp: coarse stamp per lifecycle change; ShiftBooking: check-in/out; VisitVerification: start/end of a verified visit;
    // Clinic: the static address of the practice (not a person).
    assert.deepEqual([...found.keys()].sort(), ["Clinic", "HomeVisitGeostamp", "ShiftBooking", "VisitVerification"]);
    assert.deepEqual(found.get("ShiftBooking")!.sort(), ["checkInLat", "checkInLng", "checkOutLat", "checkOutLng"]);
    assert.deepEqual(found.get("VisitVerification")!.sort(), ["endLat", "endLng", "startLat", "startLng"]);
    assert.deepEqual(found.get("HomeVisitGeostamp")!.sort(), ["lat", "lng"]);
    assert.ok(!/model \w*(Track|Trail|Breadcrumb|LocationLog|LocationPing|GpsPoint)\w* \{/i.test(schema), "no tracking-style model");
  });

  it("geostamps are written only by the lifecycle service: five call sites, one per lifecycle kind", () => {
    const writers: Array<{ file: string; kind: string }> = [];
    for (const f of walk(SRC)) {
      const t = read(f);
      for (const m of t.matchAll(/homeVisitGeostamp\.(create|createMany|upsert)\b[^\n]*/g)) {
        const line = m[0];
        const k = line.match(/"(ON_MY_WAY|ARRIVED|FINISHED|ABORTED_UNSAFE|SOS)"/) ?? line.match(/kind:\s*"(\w+)"/);
        writers.push({ file: rel(f), kind: k?.[1] ?? "UNKNOWN" });
      }
    }
    assert.deepEqual(
      writers.map((w) => `${w.file}:${w.kind}`).sort(),
      [
        "src/home-visits/home-visit-exec.service.ts:ABORTED_UNSAFE",
        "src/home-visits/home-visit-exec.service.ts:ARRIVED",
        "src/home-visits/home-visit-exec.service.ts:FINISHED",
        "src/home-visits/home-visit-exec.service.ts:ON_MY_WAY",
        "src/home-visits/home-visit-exec.service.ts:SOS",
      ],
    );
  });

  it("position columns of shifts and verifications are written only at check-in/out and visit start/end", () => {
    const sites: string[] = [];
    for (const f of walk(SRC)) {
      const t = read(f);
      for (const m of t.matchAll(/\b(checkInLat|checkOutLat|startLat|endLat)\s*:/g)) sites.push(`${rel(f)}:${m[1]}`);
    }
    assert.deepEqual(sites.sort(), [
      "src/nurse/nurse-wc-should.service.ts:endLat",
      "src/nurse/nurse-wc-should.service.ts:startLat",
      "src/nurse/shift.service.ts:checkInLat",
      "src/nurse/shift.service.ts:checkOutLat",
    ]);
  });

  it("no timer, scheduler or cron in the nurse, home-visit, field-visit or mobile code touches coordinates", () => {
    const dirs = ["nurse", "home-visits", "field-visit", "mobile"].map((d) => join(SRC, d));
    const bad: string[] = [];
    for (const f of dirs.flatMap((d) => walk(d))) {
      const t = read(f);
      const periodic = /setInterval\s*\(|@Cron\s*\(|@Interval\s*\(|node-cron|cron\.schedule|setTimeout\s*\(\s*\(\)\s*=>\s*void\s+this\.run/.test(t);
      if (periodic && /(\blat\b|\blng\b|geostamp|checkInLat|startLat|coords|latitude|longitude)/i.test(t)) bad.push(rel(f));
    }
    assert.deepEqual(bad, [], "a periodic job must never read or write positions");
  });

  it("no route accepts a track, ping, breadcrumb or position upload", () => {
    const dirs = ["nurse", "home-visits", "field-visit", "mobile"].map((d) => join(SRC, d));
    const hits: string[] = [];
    for (const f of dirs.flatMap((d) => walk(d)).filter((p) => /controller\.ts$/.test(p))) {
      for (const m of read(f).matchAll(/@(Post|Put|Patch|Get)\(\s*["'`]([^"'`]*)["'`]/g)) {
        if (/(track|ping|breadcrumb|position|locations?|heartbeat|gps)/i.test(m[2]!)) hits.push(`${rel(f)} ${m[1]} ${m[2]}`);
      }
    }
    assert.deepEqual(hits, []);
  });

  it("the web apps read the position once per tap, never as a watch or a background sync", () => {
    const hits: string[] = [];
    const once: string[] = [];
    for (const f of walk(WEB_SRC)) {
      const t = read(f);
      if (/watchPosition|PeriodicSyncManager|periodicSync|backgroundGeolocation/.test(t)) hits.push(f.slice(WEB_SRC.length));
      if (/getCurrentPosition/.test(t)) once.push(f.slice(WEB_SRC.length));
    }
    assert.deepEqual(hits, []);
    assert.deepEqual(once.sort(), ["/features/home-visits/today-route-page.tsx", "/features/nurse/nurse-shared-utils.ts"]);
  });
});
