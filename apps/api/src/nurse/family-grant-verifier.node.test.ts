/**
 * N04 (contracts 1.58.0): the Clinic's Kiorex family-grant check. The family view answers only on ACTIVE with VIEW; every other answer, error, timeout or
 * missing configuration fails closed. The request is signed (client key, timestamp, nonce, HMAC) with X-Kiorly-Org-Ref = the organisation, and its body
 * carries the three references only.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { familyGrantVerifier, MarketplaceFamilyGrantVerifier } from "./vertical-v1.service";

const env = { NODE_ENV: "test", KIORLY_API_BASE_URL: "https://kiorex.test/api/v1", KIORLY_OUTBOX_WEBHOOK_SECRET: "test-only-shared-secret-0123456789abcdef", KIORLY_PASSPORT_CLIENT_KEY: "kx_clinic_test" };
const g = { grantRef: "kx_cf_abc", orgRef: "org_1", patientRef: "kxpr_1" };
const fake = (status: number, body: unknown, seen?: { url?: string; headers?: Record<string, string>; body?: string }) =>
  (async (url: URL, init: { headers: Record<string, string>; body: string }) => {
    if (seen) Object.assign(seen, { url: String(url), headers: init.headers, body: init.body });
    return { status, json: async () => body } as unknown as Response;
  }) as unknown as typeof fetch;

describe("N04 Kiorly family-grant verifier (fail closed)", () => {
  it("ACTIVE with VIEW is the only yes; the request is signed for the organisation and carries the three references only", async () => {
    const seen: { url?: string; headers?: Record<string, string>; body?: string } = {};
    const r = await new MarketplaceFamilyGrantVerifier(env, fake(200, { status: "ACTIVE", scopes: ["VIEW"], expiresAt: new Date(Date.now() + 86_400_000).toISOString() }, seen)).verify(g);
    assert.deepEqual(r, { active: true });
    assert.equal(seen.url, "https://kiorex.test/api/v1/vertical/grants/verify");
    assert.equal(seen.headers!["x-kiorly-org-ref"], "org_1");
    for (const h of ["x-kiorly-client-key", "x-kiorly-timestamp", "x-kiorly-nonce", "x-kiorly-signature"]) assert.ok(seen.headers![h], h);
    assert.deepEqual(JSON.parse(seen.body!), g);
  });

  it("every other outcome fails closed", async () => {
    const cases: [number, unknown][] = [
      [200, { status: "ACTIVE", scopes: ["SCHEDULE"] }],
      [200, { status: "ACTIVE", scopes: ["VIEW"], expiresAt: new Date(Date.now() - 1000).toISOString() }],
      [200, { status: "REVOKED", scopes: ["VIEW"] }],
      [200, { status: "PENDING", scopes: ["VIEW"] }],
      [200, { status: "UNKNOWN" }],
      [200, null],
      [403, { code: "FEATURE_DISABLED" }],
      [401, {}],
      [500, {}],
    ];
    for (const [status, body] of cases) assert.equal((await new MarketplaceFamilyGrantVerifier(env, fake(status, body)).verify(g)).active, false, `${status} ${JSON.stringify(body)}`);
    const boom = (async () => { throw new Error("network"); }) as unknown as typeof fetch;
    assert.deepEqual(await new MarketplaceFamilyGrantVerifier(env, boom).verify(g), { active: false, reason: "KIOREX_UNREACHABLE" });
    assert.equal((await new MarketplaceFamilyGrantVerifier({ NODE_ENV: "test" }, fake(200, { status: "ACTIVE", scopes: ["VIEW"] })).verify(g)).active, false, "not configured");
  });

  it("production always uses Kiorly (never the mock); the mock is opt-out in dev and tests", async () => {
    assert.ok(familyGrantVerifier({ ...env, NODE_ENV: "production", KIORLY_FAMILY_GRANTS: "mock" }) instanceof MarketplaceFamilyGrantVerifier);
    assert.ok(familyGrantVerifier({ ...env, KIORLY_FAMILY_GRANTS: "real" }) instanceof MarketplaceFamilyGrantVerifier);
    const mock = familyGrantVerifier({ NODE_ENV: "test" });
    assert.equal((await mock.verify({ ...g, grantRef: "kx_cf_mock_kxpr_1" })).active, true);
    assert.equal((await mock.verify({ ...g, grantRef: "kx_cf_mock_kxpr_2" })).active, false);
  });
});
