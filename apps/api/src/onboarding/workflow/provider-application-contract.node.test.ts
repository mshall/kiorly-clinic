/**
 * Contract test of the LIVE provider-application adapter against contracts 1.78.0 openapi/kiorly-provider-onboarding.v1 (pinned package). An in-process
 * fake Kiorly verifies every call like the platform does (contracts verifyKiorlyRequest + X-Kiorly-Org-Ref), checks the operation exists in the OpenAPI,
 * validates the request body against its schema, and answers responses that themselves validate against the OpenAPI. Then the adapter is driven
 * end to end on the product-facing base /api/v1/partners/v1: create (Idempotency-Key, no orgRef in the body), submit, evidence pointers, the server-side
 * activation decision; a second sync reads instead of creating; a wrong secret is refused (401).
 */
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { verifyKiorlyRequest } from "@kiorly/contracts";
import { PROVIDER_ONBOARDING_SPEC_FILE } from "../../common/contract-wire";
import { providerOnboarding as po, providerOnboardingWorkflow as wf } from "@kiorly/engines";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { LiveProviderApplicationPort, PlatformApplicationError } from "./provider-application.port";

const req = createRequire(__filename);
const spec = JSON.parse(readFileSync(req.resolve(`@kiorly/contracts/openapi/${PROVIDER_ONBOARDING_SPEC_FILE}`), "utf8")) as {
  servers: { url: string }[]; paths: Record<string, Record<string, { operationId: string; requestBody?: { content: { "application/json": { schema: unknown } } }; responses: Record<string, { content?: { "application/json": { schema: unknown } } }>; parameters?: Array<{ name: string; in: string; required?: boolean }> }>>;
};
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: "onb", components: (spec as unknown as { components: unknown }).components });
const fix = (s: unknown): unknown => JSON.parse(JSON.stringify(s).replace(/"#\/components/g, '"onb#/components'));
const valid = (schema: unknown, data: unknown) => { const v = ajv.compile(fix(schema) as object); const ok = v(data); return ok ? null : ajv.errorsText(v.errors); };
const BASE_PATH = spec.servers[0]!.url; // contracts 1.78.0: /api/v1/partners/v1 (product-facing, signed)
const SECRET = "kx_test_secret_0123456789abcdef";
const KEY = "kx_test_client";
const ORG = "tenant_contract_1";

type Op = { method: string; template: string; op: (typeof spec.paths)[string][string] };
const ops: Op[] = Object.entries(spec.paths).flatMap(([template, m]) => Object.entries(m).map(([method, op]) => ({ method: method.toUpperCase(), template, op })));
const match = (method: string, path: string) => ops.find((o) => o.method === method && new RegExp(`^${o.template.replace(/\{[^}]+\}/g, "[^/]+")}$`).test(path));

describe("provider application adapter: contract test against the OpenAPI", () => {
  let server: Server, base = "";
  const calls: Array<{ method: string; path: string; op: string }> = [];
  const problems: string[] = [];
  let app: { applicationId: string; orgRef: string; revision: number; restrictedCapabilities: string[]; riskSignals: string[]; expiresAt: string; market: string; policyPackVersion: string; verticals: string[]; organizationType: string; operatingMode: string; status: string; verificationMode: string; tasks: Array<{ taskKey: string; kind: string; status: string; required: boolean; evidenceRefs: string[]; dependsOn: string[] }>; createdAt: string; updatedAt: string } | null = null;
  const idem = new Map<string, string>();
  before(async () => {
    server = createServer((rq, rs) => {
      const chunks: Buffer[] = [];
      rq.on("data", (c) => chunks.push(c));
      rq.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        const url = new URL(rq.url!, "http://x");
        const send = (status: number, body: unknown, schema?: unknown) => {
          if (schema) { const e = valid(schema, body); if (e) problems.push(`response ${url.pathname}: ${e}`); }
          rs.writeHead(status, { "content-type": "application/json" }); rs.end(JSON.stringify(body));
        };
        const v = verifyKiorlyRequest({ headers: rq.headers, method: rq.method!, path: url.pathname, body: raw, secret: SECRET }) as { ok: boolean };
        if (rq.headers["x-kiorly-client-key"] !== KEY || !v.ok || !rq.headers["x-kiorly-org-ref"]) return send(401, { code: "PARTNER_UNAUTHORIZED", message: "x" });
        if (!url.pathname.startsWith(`${BASE_PATH}/`)) { problems.push(`not under the product base ${BASE_PATH}: ${url.pathname}`); return send(404, { code: "NOT_IN_CONTRACT", message: url.pathname }); }
        const path = url.pathname.slice(BASE_PATH.length);
        const o = match(rq.method!, path);
        if (!o) { problems.push(`no such operation ${rq.method} ${path}`); return send(404, { code: "NOT_IN_CONTRACT", message: path }); }
        calls.push({ method: rq.method!, path, op: o.op.operationId });
        for (const p of o.op.parameters ?? []) if (p.in === "header" && p.required && !rq.headers[p.name.toLowerCase()]) problems.push(`${o.op.operationId}: missing header ${p.name}`);
        if (o.op.requestBody) { const e = valid(o.op.requestBody.content["application/json"].schema, raw ? JSON.parse(raw) : undefined); if (e) problems.push(`request ${o.op.operationId}: ${e}`); }
        const now = new Date().toISOString();
        const appSchema = o.op.responses["200"]?.content?.["application/json"].schema ?? o.op.responses["201"]?.content?.["application/json"].schema;
        switch (o.op.operationId) {
          case "createProviderApplication": {
            const k = String(rq.headers["idempotency-key"]);
            if (idem.has(k)) return send(200, app, appSchema);
            const b = JSON.parse(raw);
            const pack = po.packFor(b.market);
            const rec = wf.createRecord({ applicationId: "x", orgRef: ORG, countryCode: b.market, verticals: b.verticals, organizationType: b.organizationType, operatingMode: b.operatingMode, verificationMode: "FIXTURE", at: now, by: "ops" }, pack);
            // the contract caps policyPackVersion at 60 characters; the engine's composed version is longer (reported drift), so the fake answers a contract-valid one
            if ("orgRef" in b) problems.push("orgRef must never be in the body (1.78.0: the signed header only)");
            app = { applicationId: "pap_contract_0001", orgRef: String(rq.headers["x-kiorly-org-ref"]), revision: 0, market: b.market, policyPackVersion: rec.policyVersion, verticals: b.verticals, organizationType: b.organizationType, operatingMode: b.operatingMode, status: "DRAFT", verificationMode: "FIXTURE",
              tasks: Object.values(rec.tasks).map((t) => ({ taskKey: t.key, kind: t.kind, status: t.status, required: t.mandatory, evidenceRefs: [], dependsOn: t.dependsOn })), restrictedCapabilities: [], riskSignals: [], expiresAt: rec.expiresAt, createdAt: now, updatedAt: now };
            idem.set(k, app.applicationId);
            return send(201, app, o.op.responses["201"]!.content!["application/json"].schema);
          }
          case "getProviderApplication": return send(200, app, appSchema);
          case "submitProviderApplication": app!.status = "SUBMITTED"; return send(200, app, appSchema);
          case "attachProviderTaskEvidence": {
            const key = decodeURIComponent(path.split("/")[4]!);
            const t = app!.tasks.find((x) => x.taskKey === key);
            if (!t) return send(404, { code: "UNKNOWN_TASK", message: key });
            t.status = "SUBMITTED"; t.evidenceRefs.push(JSON.parse(raw).evidenceRef);
            return send(200, app, appSchema);
          }
          case "getProviderActivationGates": {
            const gates = ["SOFTWARE_SUBSCRIPTION", "MARKETPLACE_PARTICIPATION", "PAYMENT_ACCEPTANCE", "PAYOUT_ELIGIBILITY", "REGULATED_CLINICAL"].map((g) => ({ gate: g, scope: { level: "ORGANISATION", ref: ORG }, open: false, blockedBy: ["MANDATORY_UNMET", "NOT_PRODUCTION_VERIFIED"], evaluatedAt: now }));
            return send(200, { applicationId: app!.applicationId, risk: { tier: "MEDIUM", reasons: ["FIXTURE_VERIFICATION"], forceManualReview: true }, unmetMandatory: ["ems_licence"], restrictedCapabilities: [], gates }, o.op.responses["200"]!.content!["application/json"].schema);
          }
        }
        send(500, { code: "UNHANDLED", message: "x" });
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`; // the Kiorly API base; the adapter adds /partners/v1/provider-applications
  });
  after(() => new Promise<void>((r) => server.close(() => r())));

  const record = (status: po.ApplicationStatus) => {
    const pack = po.packFor("EG");
    const r = wf.createRecord({ applicationId: `kiorly-clinic:${ORG}`, orgRef: ORG, countryCode: "EG", verticals: ["CLINIC"], organizationType: "INDEPENDENT_PROFESSIONAL", operatingMode: "KIORLY_STANDALONE", verificationMode: "FIXTURE", at: new Date().toISOString(), by: "t" }, pack);
    r.status = status;
    for (const t of Object.values(r.tasks)) if (t.mandatory && status !== "DRAFT") t.status = "SUBMITTED";
    return r;
  };

  it("create (Idempotency-Key), submit, one evidence pointer per submitted task, then the server-side gates; every call signed and in the contract", async () => {
    const port = new LiveProviderApplicationPort({ base, clientKey: KEY, clientSecret: SECRET });
    const r = await port.sync({ orgRef: ORG, record: record("SUBMITTED"), platformApplicationId: null });
    assert.deepEqual(problems, []);
    assert.equal(r.platformApplicationId, "pap_contract_0001");
    assert.equal(r.platformStatus, "SUBMITTED");
    assert.equal(r.gates.length, 5);
    assert.ok(r.gates.every((g) => g.open === false && g.blockedBy?.includes("NOT_PRODUCTION_VERIFIED")), "fixture verification never opens a gate");
    const seq = calls.map((c) => c.op);
    assert.deepEqual([seq[0], seq[1], seq[seq.length - 1]], ["createProviderApplication", "submitProviderApplication", "getProviderActivationGates"]);
    assert.ok(seq.filter((x) => x === "attachProviderTaskEvidence").length >= 1);
    assert.ok(app!.tasks.every((t) => t.evidenceRefs.every((e) => /^kiorly-clinic:tenant_contract_1:prver:[a-z_]+$/.test(e))), "evidence is an opaque pointer, never a document");
  });

  it("a second sync reads the application (no second create, no re-submit); the decision's unmet requirements come back too", async () => {
    calls.length = 0;
    const port = new LiveProviderApplicationPort({ base, clientKey: KEY, clientSecret: SECRET });
    const r = await port.sync({ orgRef: ORG, record: record("SUBMITTED"), platformApplicationId: "pap_contract_0001" });
    assert.deepEqual(calls.map((c) => c.op), ["getProviderApplication", "getProviderActivationGates"]);
    assert.equal(r.gates.length, 5);
    assert.deepEqual(r.unmetMandatory, ["ems_licence"]);
    assert.deepEqual(problems, []);
  });

  it("a wrong secret is refused by the signature check (401 PARTNER_UNAUTHORIZED), surfaced as a coded error", async () => {
    const port = new LiveProviderApplicationPort({ base, clientKey: KEY, clientSecret: "not-the-secret-000000000000" });
    await assert.rejects(port.sync({ orgRef: ORG, record: record("DRAFT"), platformApplicationId: null }), (e: unknown) => e instanceof PlatformApplicationError && e.code === "PARTNER_UNAUTHORIZED" && e.status === 401);
  });
});
