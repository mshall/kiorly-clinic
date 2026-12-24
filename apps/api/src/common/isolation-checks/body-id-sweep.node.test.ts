// AH-C6 T-02 gate (unit, no database): every route that takes a tenant-owned id in its body or query is covered by the sweep,
// or is on the shrink-only allow-list. The generated inventory is the committed OpenAPI document, so a new route is picked up
// without anyone editing a list.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { UNMAPPED_ALLOWLIST_CEILING, UNMAPPED_ALLOWLIST } from "./body-id-sweep-allowlist";
import { buildBody, classifyField, discoverIdOps, gateViolations, parseModels, sweepModel, type OpenApiDoc } from "./body-id-sweep";

const API = join(__dirname, "../../..");
const doc = JSON.parse(readFileSync(join(API, "openapi/openapi.json"), "utf8")) as OpenApiDoc;
const models = parseModels(readFileSync(join(API, "prisma/schema.prisma"), "utf8"));
/** The ceiling can only go down. Raising this number is the act the gate exists to stop; it was 75 on 25 Dec 2026 (W152, MEASURED). */
const CEILING_EVER = 75;

const mini = (paths: OpenApiDoc["paths"], schemas: Record<string, unknown> = {}) => ({ paths, components: { schemas } }) as OpenApiDoc;
const bodyOf = (properties: Record<string, unknown>, required: string[] = []) => ({ requestBody: { content: { "application/json": { schema: { type: "object", required, properties } } } } });

describe("AH-C6 T-02 body-id sweep: route inventory gate", () => {
  const ops = discoverIdOps(doc);

  it("generated inventory is non-trivial and sees body, nested body and query ids", () => {
    assert.ok(ops.length > 250, `expected hundreds of id-bearing routes, got ${ops.length}`);
    const wait = ops.find((o) => o.method === "POST" && o.path === "/scheduling/waitlist");
    assert.ok(wait?.fields.some((f) => f.location === "body" && f.path === "patientId"));
    assert.ok(ops.some((o) => o.fields.some((f) => f.location === "body" && f.path.includes("."))), "nested body ids are discovered");
    assert.ok(ops.some((o) => o.fields.some((f) => f.location === "query")), "query ids are discovered");
  });

  it("every id field is mapped to a model or is on the shrink-only allow-list; no stale entries", () => {
    assert.deepEqual(gateViolations({ ops, models }), []);
  });

  it("allow-list is shrink-only: ceiling equals the list length and never exceeds the measured maximum", () => {
    assert.equal(UNMAPPED_ALLOWLIST.length, UNMAPPED_ALLOWLIST_CEILING);
    assert.ok(UNMAPPED_ALLOWLIST_CEILING <= CEILING_EVER, "the allow-list may only shrink");
    assert.equal(new Set(UNMAPPED_ALLOWLIST.map((a) => a.key)).size, UNMAPPED_ALLOWLIST.length, "no duplicate entries");
  });

  it("the sweep actually targets most fields (tenant-owned models, plus a body tenantId)", () => {
    let swept = 0, total = 0;
    for (const o of ops) for (const f of o.fields) { total++; if (sweepModel(classifyField(f, o.path, models))) swept++; }
    assert.ok(swept / total > 0.75, `sweep covers ${swept}/${total}`);
    assert.ok(ops.some((o) => o.fields.some((f) => f.name === "tenantId" && sweepModel(classifyField(f, o.path, models)) === "Tenant")), "body tenantId is swept as Tenant");
  });

  // ---- negative fixtures: these MUST fail the gate
  it("negative: a NEW route with an unmappable id field fails the gate", () => {
    const d = mini({ "/zzz/widgets": { post: bodyOf({ gizmoRef: { type: "string" }, frobnicatorId: { type: "string" } }) as never } });
    const v = gateViolations({ ops: discoverIdOps(d), models, allowlist: [] });
    assert.equal(v.length, 1);
    assert.match(v[0]!, /NEW uncovered id field.*POST \/zzz\/widgets :: frobnicatorId/);
  });
  it("negative: a NEW route with a nested unmappable id and a query id fails the gate", () => {
    const d = mini({ "/zzz/things": { post: { ...bodyOf({ items: { type: "array", items: { type: "object", properties: { quuxId: { type: "string" } } } } }), parameters: [{ name: "zorpId", in: "query" }] } as never } });
    const v = gateViolations({ ops: discoverIdOps(d), models, allowlist: [] });
    assert.deepEqual(v.map((x) => x.slice(x.indexOf("POST"))).sort(), ["POST /zzz/things :: items.quuxId", "POST /zzz/things :: zorpId"]);
  });
  it("negative: a stale allow-list entry (route gone or now mapped) fails the gate", () => {
    const d = mini({ "/zzz/ok": { post: bodyOf({ patientId: { type: "string" } }) as never } });
    const v = gateViolations({ ops: discoverIdOps(d), models, allowlist: [{ key: "POST /zzz/ok :: patientId", reason: "x" }, { key: "POST /gone :: fooId", reason: "x" }] });
    assert.equal(v.length, 2);
    assert.ok(v.every((x) => x.startsWith("STALE")));
  });
  it("positive: a mapped tenant-owned id (patientId) passes with an empty allow-list", () => {
    const d = mini({ "/zzz/ok": { post: bodyOf({ patientId: { type: "string" }, subjectPatientId: { type: "string" } }) as never } });
    assert.deepEqual(gateViolations({ ops: discoverIdOps(d), models, allowlist: [] }), []);
  });

  it("buildBody injects the foreign id at the nested path, fills required fields and own ids elsewhere", () => {
    const d = mini({}, { Line: { type: "object", required: ["catalogItemId", "qty"], properties: { catalogItemId: { type: "string" }, qty: { type: "integer" } } } });
    const schema = { type: "object", required: ["clinicId", "when", "lines"], properties: { clinicId: { type: "string" }, when: { type: "string", format: "date-time" }, patientId: { type: "string" }, lines: { type: "array", items: { $ref: "#/components/schemas/Line" } } } };
    const ctx = { doc: d, ownId: (m: string | undefined, f: string) => `own-${m ?? "?"}-${f}`, classify: (f: string) => (f === "clinicId" ? "Clinic" : undefined) };
    const b = buildBody(ctx, schema, "lines.catalogItemId", "FOREIGN-ID") as Record<string, unknown>;
    assert.equal(b.clinicId, "own-Clinic-clinicId");
    assert.equal(b.when, "2030-01-01T10:00:00.000Z");
    assert.deepEqual(b.lines, [{ catalogItemId: "FOREIGN-ID", qty: 1 }]);
    assert.equal("patientId" in b, false, "optional fields stay out");
    const top = buildBody(ctx, schema, "patientId", "FOREIGN-ID") as Record<string, unknown>;
    assert.equal(top.patientId, "FOREIGN-ID");
  });
});
