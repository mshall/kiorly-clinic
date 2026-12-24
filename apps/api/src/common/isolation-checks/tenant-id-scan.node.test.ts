// AH-C6 F-10 unit gate. Negative fixtures MUST be flagged; scoped, verified and annotated fixtures MUST NOT; the real tree may not get worse.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { countByFile, isScannable, ratchetViolations, readFiles, scanTenantScope, tenantKeyedModels, walkSrc } from "./tenant-id-scan";

const MODELS = new Set(["patient", "invoice", "appointment"]);
const scan = (text: string, file = "x/x.service.ts") => scanTenantScope([{ file, text }], MODELS);

describe("AH-C6 F-10 tenant-id scanner: negative fixtures (must be flagged)", () => {
  it("a controller that reads a tenant-owned row by a request id with no tenant key", () => {
    const f = scan(`export class C { @Get(':id') get(@Param('id') id: string) { return this.prisma.patient.findFirst({ where: { id } }); } }`, "x/x.controller.ts");
    assert.equal(f.length, 1);
    assert.equal(f[0]!.kind, "controller");
  });
  it("a service findUnique by the request id", () => {
    assert.equal(scan(`class S { async get(id: string) { return this.prisma.invoice.findUnique({ where: { id } }); } }`).length, 1);
  });
  it("a write by id with no earlier scoped read in the method", () => {
    assert.equal(scan(`class S {\n  async pay(id: string) {\n    await this.prisma.invoice.update({ where: { id }, data: { paid: true } });\n  }\n}`).length, 1);
  });
  it("a findMany without any where, a deleteMany with a where on other keys, and a tx client", () => {
    const f = scan(`class S {\n  a() { return this.prisma.patient.findMany({ take: 5 }); }\n  b(x: string) { return tx.appointment.deleteMany({ where: { patientId: x } }); }\n}`);
    assert.deepEqual(f.map((x) => x.op).sort(), ["deleteMany", "findMany"]);
  });
  it("a where variable that never mentions the tenant", () => {
    assert.equal(scan(`class S {\n  async a(id: string) {\n    const where = { id, status: 'OPEN' };\n    return this.prisma.invoice.findFirst({ where });\n  }\n}`).length, 1);
  });
  it("a scoped read in ANOTHER method does not excuse a by-id write elsewhere", () => {
    const f = scan(`class S {\n  async a(t: string, id: string) { await this.prisma.invoice.findFirst({ where: { tenantId: t, id } }); }\n  async b(id: string) { await this.prisma.invoice.update({ where: { id }, data: {} }); }\n}`);
    assert.equal(f.length, 1);
    assert.equal(f[0]!.op, "update");
  });
  it("an annotation with no reason or an unknown kind does not excuse the call", () => {
    assert.equal(scan(`class S {\n  a(id: string) {\n    // tenant-scope: because\n    return this.prisma.patient.findFirst({ where: { id } });\n  }\n}`).length, 1);
    assert.equal(scan(`class S {\n  a(id: string) {\n    // tenant-scope: system\n    return this.prisma.patient.findFirst({ where: { id } });\n  }\n}`).length, 1);
  });
});

describe("AH-C6 F-10 tenant-id scanner: good fixtures (must be clean)", () => {
  it("inline tenantId, a tenant relation, a scope helper, and a declared where variable", () => {
    const f = scan(`class S {
  async a(t: string, id: string) {
    await this.prisma.patient.findFirst({ where: { tenantId: t, id } });
    await this.prisma.invoice.findMany({ where: { tenant: { id: t } } });
    await this.prisma.appointment.findMany({ where: { ...clinicScope(u), status: 'X' } });
    const where = { tenantId: t, id };
    return this.prisma.invoice.findFirst({ where });
  }
}`);
    assert.deepEqual(f, []);
  });
  it("load scoped then write by id in the same method; non-tenant model; create; test files not scanned", () => {
    assert.deepEqual(scan(`class S {\n  async a(t: string, id: string) {\n    const p = await this.prisma.patient.findFirst({ where: { tenantId: t, id } });\n    await this.prisma.patient.update({ where: { id: p!.id }, data: {} });\n    await this.prisma.country.findMany({ where: { code: 'EG' } });\n    await this.prisma.patient.create({ data: { tenantId: t } });\n  }\n}`), []);
    assert.equal(isScannable("a/b.test.ts"), false);
    assert.equal(isScannable("a/b.integration.test.ts"), false);
    assert.equal(isScannable("a/b.service.ts"), true);
  });
  it("annotations with a kind and a reason excuse the call (same line or two lines above)", () => {
    assert.deepEqual(scan(`class S {\n  a(id: string) {\n    // tenant-scope: public-token booking link, token proves the clinic\n    return this.prisma.patient.findFirst({ where: { id } });\n  }\n  b(id: string) { return this.prisma.invoice.findFirst({ where: { id } }); /* x */ } // tenant-scope: by-id-verified caller checked ownership above\n}`).map((x) => x.line), []);
  });
});

describe("AH-C6 F-10 ratchet on the real tree", () => {
  const apiRoot = join(__dirname, "../../..");
  const src = join(apiRoot, "src");
  const baseline = JSON.parse(readFileSync(join(__dirname, "tenant-id-scan-baseline.json"), "utf8")) as { files: Record<string, number> };
  const findings = scanTenantScope(readFiles(walkSrc(src)).map((x) => ({ ...x, file: relative(src, x.file) })), tenantKeyedModels(readFileSync(join(apiRoot, "prisma/schema.prisma"), "utf8")));
  it("positive control: the scanner sees real unscoped calls (so zero-growth is meaningful)", () => {
    assert.ok(findings.length > 500, `expected the measured baseline population, got ${findings.length}`);
  });
  it("no file has more unscoped tenant-keyed queries than its baseline (new files start at 0)", () => {
    assert.deepEqual(ratchetViolations(countByFile(findings), baseline.files), []);
  });
  it("the ratchet function itself fails a raised count and a new file", () => {
    assert.equal(ratchetViolations({ "a.ts": 3 }, { "a.ts": 2 }).length, 1);
    assert.equal(ratchetViolations({ "new.service.ts": 1 }, {}).length, 1);
    assert.deepEqual(ratchetViolations({ "a.ts": 1 }, { "a.ts": 2 }), []);
  });
});
