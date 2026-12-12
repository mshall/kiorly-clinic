import assert from "node:assert/strict";
import { test } from "node:test";
import { earningsSyncConfig, EarningsSyncService, statementFacts } from "./earnings-sync.service";

const stmt = (o: Record<string, unknown> = {}) => ({ id: "s1", tenantId: "t1", clinicianId: "doc1", currency: "EGP", status: "APPROVED", totalsJson: { netPayable: 1500.5, payouts: 0 }, approvedAt: new Date("2027-02-01T00:00:00Z"), updatedAt: new Date("2027-02-01T00:00:00Z"), ...o });
const sum = (facts: ReturnType<typeof statementFacts>, status: string) => facts.filter((f) => f.status === status).reduce((a, f) => a + f.amountMinor, 0);

test("off unless the address, keys and an earnings list are all set", () => {
  const env = { KIORLY_PRO_CALENDAR_URL: "https://kx.test", KIORLY_PRO_CALENDAR_PRODUCT_KEY: "k", KIORLY_PRO_CALENDAR_SECRET: "s", KIORLY_PRO_CALENDAR_ORGS: "t1" } as NodeJS.ProcessEnv;
  assert.equal(earningsSyncConfig(env), null);
  assert.deepEqual(earningsSyncConfig({ ...env, KIORLY_PRO_EARNINGS_ORGS: "t1" })?.orgs, ["t1"]);
});

test("approved is expected, paid in full is settled, a part payment is split without changing the total", () => {
  assert.deepEqual(statementFacts(stmt()), [{ reference: "s1", kind: "PROFESSIONAL_SERVICE", amountMinor: 150050, status: "EXPECTED" }]);
  assert.deepEqual(statementFacts(stmt({ status: "PAID", totalsJson: { netPayable: 0, payouts: 1500.5 } })), [{ reference: "s1", kind: "PROFESSIONAL_SERVICE", amountMinor: 150050, status: "SETTLED" }]);
  const part = statementFacts(stmt({ status: "PAID", totalsJson: { netPayable: 500.5, payouts: 1000 } }));
  assert.equal(sum(part, "SETTLED"), 100000);
  assert.equal(sum(part, "EXPECTED"), 50050);
  assert.equal(statementFacts(stmt({ currency: "KWD" }))[0]!.amountMinor, 1500500);
  assert.deepEqual(statementFacts(stmt({ totalsJson: {} })), []);
});

test("sends amounts and ids only; an unlinked doctor and an outage are retried", async () => {
  const svc = new EarningsSyncService({ doctorStatement: { findMany: async () => [stmt()] } } as never);
  svc.config = { url: "https://kx.test", productKey: "ff_kiorly-clinic_dev", secret: "s", orgs: ["t1"] };
  const bodies: Record<string, unknown>[] = [];
  let status = 503;
  svc.http = async (_url, init) => { bodies.push(JSON.parse(init.body)); return { status }; };
  assert.deepEqual(await svc.tick(), { sent: 0, complete: false });
  status = 404;
  assert.deepEqual(await svc.tick(), { sent: 0, complete: true });
  status = 201;
  assert.deepEqual(await svc.tick(), { sent: 1, complete: true });
  assert.deepEqual(await svc.tick(), { sent: 0, complete: true });
  assert.deepEqual(Object.keys(bodies[0]!).sort(), ["amountMinor", "currency", "kind", "occurredAt", "orgRef", "practitionerRef", "reference", "source", "status"]);
});
