/**
 * G01 S12 R025 (lane s12a), Clinic part: every in-process cache and every shared-cache HTTP header in the Clinic API is registered with what it holds and what it is keyed by.
 * Synthetic, pure node tests, no database. A new cache, a changed key or a new public header fails until it is reviewed and registered (a reviewed boundary change).
 *  - TENANT_KEYED: holds tenant data and its key starts with the tenant id (and the user id);
 *  - PUBLIC_KEYS / CONFIG: public key sets or operator configuration, no patient or organisation record;
 *  - DISTRICT_PAIRS: travel minutes between two district ids (no person, no address);
 *  - TENANT_CHECKED_ENGINE: a process-internal store of workflow executions of several tenants; the runtime reads it only with the tenant.
 * Shared-cache headers (`public`) are limited to content that is public by design, addressed by a slug or key in the URL.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { TtlCache } from "../common/ttl-cache";

const SRC = join(__dirname, "..");
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, "$1");
function sources(): Array<{ file: string; raw: string; text: string }> {
  const out: Array<{ file: string; raw: string; text: string }> = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules") walk(p); continue; }
      if (e.name.endsWith(".ts") && !/\.(test|spec)\.ts$/.test(e.name)) { const raw = readFileSync(p, "utf8"); out.push({ file: relative(SRC, p), raw, text: strip(raw) }); }
    }
  };
  walk(SRC);
  return out;
}
/** Cache declarations: `const|private|... xCache = new Map|TtlCache`, or a bare `new TtlCache<`. Local variables inside functions are indented deeper than two spaces and named without `cache`. */
export function cacheDecls(text: string): string[] {
  const named = [...text.matchAll(/^(?: {0,2}(?:private\s+|protected\s+|public\s+)?(?:readonly\s+)?|(?:export\s+)?const\s+)(\w*[cC]ache\w*)\s*(?::[^=]+)?=\s*new\s+(?:Map|TtlCache)\b/gm)].map((m) => m[1]);
  const named2 = [...text.matchAll(/^(?:export\s+)?const\s+(\w*[cC]ache\w*)\s*=\s*new\s+(?:Map|TtlCache)\b/gm)].map((m) => m[1]);
  return [...new Set([...named, ...named2])].sort();
}

type Entry = { file: string; decls: string[]; scope: "TENANT_KEYED" | "PUBLIC_KEYS" | "CONFIG" | "DISTRICT_PAIRS" | "TENANT_CHECKED_ENGINE" | "GENERIC_STORE"; holds: string; keyProof: string[] };
const REGISTER: readonly Entry[] = [
  { file: "common/ttl-cache.ts", decls: [], scope: "GENERIC_STORE", holds: "generic in-process TTL store; instances are registered below by their owner", keyProof: ["class TtlCache<T>"] },
  { file: "clinics/clinics.service.ts", decls: ["clinicListCache"], scope: "TENANT_KEYED", holds: "clinic list of one tenant and user", keyProof: ["`clinics:${tenantId}:${user.userId}:${includeInactive ? \"all\" : \"active\"}`", "deletePrefix(`clinics:${tenantId}:`)"] },
  { file: "auth/kiorly-bearer.service.ts", decls: ["jwksCache"], scope: "PUBLIC_KEYS", holds: "remote public key sets of the token issuer", keyProof: ["jwksCache.get(cfg.jwksUrl)"] },
  { file: "home-visits/maps/amazon-route-maps.adapter.ts", decls: ["cache"], scope: "DISTRICT_PAIRS", holds: "travel minutes between two district ids", keyProof: ["`${a}|${b}`"] },
  { file: "providers/ai/ai-secret-resolver.ts", decls: ["smCache"], scope: "CONFIG", holds: "a provider API secret by secret reference (in process only)", keyProof: ["smCache.get(ref)"] },
  { file: "workflow-automation/execution-store.ts", decls: ["cache"], scope: "TENANT_CHECKED_ENGINE", holds: "workflow executions of several tenants, engine internal", keyProof: ["get(id: string)"] },
];
/** Files that may send a shared-cache (public) Cache-Control. */
const PUBLIC_HEADER_FILES: readonly string[] = [
  "cohorts/public-cohorts.controller.ts", "kiorly/public-kiorly-fees.controller.ts", "marketplace/public-booking-page.controller.ts",
  "passport-portal/passport-portal.controller.ts", "plans/public-plans.controller.ts",
];
const PUBLIC_HEADER = /cache-control["']?[^\n]{0,60}\bpublic\b/i;
const PERSON_KEY = /\b(?:patientId|patientSub|nationalId|phone|email|visitId|appointmentId)\b/;

describe("S12-R025 every in-process cache is registered and keyed without a person or foreign tenant", () => {
  const all = sources();
  it("the cache declarations in source equal the register: a new cache fails until it is reviewed", () => {
    const found = all.map((s) => ({ file: s.file, decls: cacheDecls(s.text) })).filter((s) => s.decls.length).sort((a, b) => a.file.localeCompare(b.file));
    const expected = REGISTER.filter((e) => e.decls.length).map((e) => ({ file: e.file, decls: [...e.decls].sort() })).sort((a, b) => a.file.localeCompare(b.file));
    assert.deepEqual(found, expected);
  });
  it("each registered key expression is still in the source (a changed key is reviewed)", () => {
    for (const e of REGISTER) {
      const f = all.find((s) => s.file === e.file);
      assert.ok(f, e.file);
      for (const k of e.keyProof) assert.ok(f.raw.includes(k), `${e.file}: ${k}`);
    }
  });
  it("the only TtlCache instance is the tenant-keyed clinic list, and no key expression names a person", () => {
    const uses = all.filter((s) => /new TtlCache</.test(s.text) && s.file !== "common/ttl-cache.ts").map((s) => s.file);
    assert.deepEqual(uses, ["clinics/clinics.service.ts"]);
    for (const e of REGISTER) for (const k of e.keyProof) assert.equal(PERSON_KEY.test(k), false, k);
  });
  it("the clinic list key starts with the tenant id and a write drops exactly that tenant's prefix", () => {
    const s = all.find((x) => x.file === "clinics/clinics.service.ts")!.raw;
    assert.ok(s.indexOf("`clinics:${tenantId}:") > 0);
    assert.ok(s.includes("bustClinicListCache(tenantId)"));
  });
  it("behaviour: dropping one tenant's prefix leaves another tenant's entries, even when one tenant id is a prefix of the other", () => {
    const c = new TtlCache<string[]>(60_000);
    c.set("clinics:t1:u1:active", ["A"]);
    c.set("clinics:t10:u1:active", ["B"]);
    c.set("clinics:t2:u1:active", ["C"]);
    c.deletePrefix("clinics:t1:");
    assert.equal(c.get("clinics:t1:u1:active"), undefined);
    assert.deepEqual(c.get("clinics:t10:u1:active"), ["B"]);
    assert.deepEqual(c.get("clinics:t2:u1:active"), ["C"]);
  });
  it("behaviour: an expired entry is never served", () => {
    const c = new TtlCache<number>(1);
    c.set("k", 1, -1);
    assert.equal(c.get("k"), undefined);
  });
  it("the multi-tenant execution store is read only through tenant-checked runtime calls, with the tenant taken from the signed-in user", () => {
    const svc = all.find((x) => x.file === "workflow-automation/workflow-automation.service.ts")!.text;
    assert.ok(svc.includes("const t = requireTenantId(u); return this.exclusive(t, () => this.rt.all(t)"));
    assert.ok(svc.includes("this.rt.get(id, t)"));
    assert.ok(svc.includes("this.rt.approve(id, t,"));
  });
});

describe("S12-R025 shared-cache headers are limited to public content", () => {
  const all = sources();
  it("only the registered public-content controllers send Cache-Control: public", () => {
    const found = all.filter((s) => PUBLIC_HEADER.test(s.text)).map((s) => s.file).sort();
    assert.deepEqual(found, [...PUBLIC_HEADER_FILES].sort());
  });
  it("each of them is addressed by a slug or key in the URL, so a shared cache cannot mix tenants", () => {
    for (const f of PUBLIC_HEADER_FILES) {
      const t = all.find((s) => s.file === f)!.raw;
      assert.ok(/@Get\("[^"]*(:\w+)[^"]*"\)|@Get\(\)|@Controller\("[^"]*"\)/.test(t), f);
    }
    const bookingPage = all.find((s) => s.file === "marketplace/public-booking-page.controller.ts")!.raw;
    assert.ok(bookingPage.includes('s ? "no-store"'), "a tracked visit is never shared-cached");
    const portal = all.find((s) => s.file === "passport-portal/passport-portal.controller.ts")!.raw;
    assert.ok(portal.includes('p ? "public, max-age=60" : "no-store"'), "an unpublished portal is never shared-cached");
  });
});

describe("S12-R025 red-first: the scanners fail on synthetic violations", () => {
  it("finds a new cache, a person key and a public header", () => {
    assert.deepEqual(cacheDecls("const sessionCache = new Map<string, X>();"), ["sessionCache"]);
    assert.deepEqual(cacheDecls("export class A {\n  private readonly roleCache = new Map<string, Y>();\n}"), ["roleCache"]);
    assert.deepEqual(cacheDecls("function f() {\n    const cache = new Map<string, number>();\n}"), []);
    assert.equal(PERSON_KEY.test("`${tenantId}:${patientId}`"), true);
    assert.equal(PERSON_KEY.test("`clinics:${tenantId}:${user.userId}`"), false);
    assert.equal(PUBLIC_HEADER.test('res.setHeader("Cache-Control", "public, max-age=60")'), true);
    assert.equal(PUBLIC_HEADER.test('res.setHeader("Cache-Control", "private, no-store")'), false);
  });
});
