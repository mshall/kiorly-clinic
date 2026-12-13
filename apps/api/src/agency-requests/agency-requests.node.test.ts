import assert from "node:assert/strict";
import test from "node:test";
import { createHash, createHmac } from "node:crypto";
import { MockAgencyRequestsClient, RealAgencyRequestsClient, agencyRequestsClientFromEnv } from "./agency-requests.client";

test("mock by default; each organisation answers only its own set, in order", async () => {
  assert.ok(agencyRequestsClientFromEnv({}) instanceof MockAgencyRequestsClient);
  const c = new MockAgencyRequestsClient();
  assert.equal((await c.list("org-a")).length, 2);
  await assert.rejects(c.respond("org-a", "mock-request-1", { status: "COMPLETED" }));
  await c.respond("org-a", "mock-request-1", { status: "ACCEPTED", scheduledAt: "2027-03-01T10:00:00.000Z" });
  await c.respond("org-a", "mock-request-2", { status: "DECLINED" });
  assert.deepEqual((await c.list("org-a")).map((r) => r.status), ["ACCEPTED"]);
  assert.equal((await c.list("org-b")).length, 2);
});

test("real mode signs the call for the organisation and maps refusals", async () => {
  const seen: { url: string; headers: Record<string, string>; method: string }[] = [];
  let status = 200;
  const fake = (async (url: URL, init: RequestInit) => {
    seen.push({ url: String(url), headers: init.headers as Record<string, string>, method: init.method! });
    return new Response("[]", { status });
  }) as unknown as typeof fetch;
  const env = { KIORLY_API_BASE_URL: "http://kiorex.test/api/v1", KIORLY_OUTBOX_WEBHOOK_SECRET: "synthetic-secret-0123456789012345" };
  const c = new RealAgencyRequestsClient(env, fake);
  assert.deepEqual(await c.list("org-a"), []);
  const h = seen[0]!.headers;
  assert.equal(h["x-kiorly-org-ref"], "org-a");
  const path = new URL(seen[0]!.url).pathname;
  assert.equal(path, "/api/v1/vertical/medical-travel/coordinations");
  assert.ok(h["x-kiorly-signature"] && h["x-kiorly-timestamp"] && h["x-kiorly-nonce"]);
  status = 409;
  await assert.rejects(c.respond("org-a", "req-1", { status: "ACCEPTED" }), /moved on/);
  status = 500;
  await assert.rejects(c.list("org-a"), /could not be reached/);
});
