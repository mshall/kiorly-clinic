import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditIntegrityEnabled } from "./audit-integrity.service";
import { AuditDigestService, AuditDigestScheduler } from "./audit-digest.service";
import { AuditChain, type AuditRowLite, canonical, compareWithBaseline, cuidTime, rowDigest } from "./audit-integrity";

const row = (n: number, over: Partial<AuditRowLite> = {}): AuditRowLite => ({
  id: `c${(1_764_000_000_000 + n * 1000).toString(36).padStart(8, "0")}${"x".repeat(16)}`,
  tenantId: "t1", actorId: "u1", clinicId: null, action: "UPDATE_PATIENT", resource: "Patient", resourceId: `p${n}`, patientId: null, patientMrn: null,
  metadata: { b: 2, a: 1 }, createdAt: new Date(1_764_000_000_000 + n * 1000), ...over,
});
const build = (rows: AuditRowLite[]) => { const c = new AuditChain({ now: () => 1_764_100_000_000 }); rows.forEach((r) => c.add(r)); return c.result(); };
const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n, 12));

describe("E48 audit chain (pure)", () => {
  it("canonical JSON ignores key order and undefined", () => {
    assert.equal(canonical({ b: 1, a: [2, { d: 1, c: undefined }] }), canonical({ a: [2, { d: 1 }], b: 1 }));
  });
  it("is deterministic and sensitive to every immutable field", () => {
    const base = row(1);
    assert.equal(rowDigest(base), rowDigest({ ...base, metadata: { a: 1, b: 2 } }));
    for (const change of [{ actorId: "u2" }, { action: "X" }, { resourceId: "z" }, { metadata: { a: 1, b: 3 } }, { createdAt: new Date(base.createdAt.getTime() + 1) }, { patientId: "p" }] as Partial<AuditRowLite>[])
      assert.notEqual(rowDigest({ ...base, ...change }), rowDigest(base), JSON.stringify(change));
  });
  it("detects a changed, a deleted and a back-dated inserted row against a baseline, and names the first suspect day", () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(i, { createdAt: day(Math.floor(i / 3)), id: `cid${i}` }));
    const good = build(rows);
    const baseline = good.days.map((d) => ({ day: d.day, digest: d.digest }));
    assert.deepEqual(compareWithBaseline(build(rows).days, baseline).findings, [], "untouched log verifies");
    const edited = rows.map((r, i) => (i === 4 ? { ...r, action: "DELETE_PATIENT" } : r));
    const e = compareWithBaseline(build(edited).days, baseline);
    assert.equal(e.firstDay, "2026-01-02", "row 4 is on the second day");
    assert.equal(e.verifiedThrough, "2026-01-01", "the first day is still proven");
    assert.ok(e.findings.length >= 3, "every later day differs too (cumulative chain)");
    const deleted = rows.filter((_, i) => i !== 7);
    assert.equal(compareWithBaseline(build(deleted).days, baseline).firstDay, "2026-01-03");
    const backdated = [...rows, row(99, { id: "cid99", createdAt: day(0) })].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
    assert.equal(compareWithBaseline(build(backdated).days, baseline).firstDay, "2026-01-01");
  });
  it("new rows after the baseline day do not break earlier days, and a wholly missing day is reported", () => {
    const rows = Array.from({ length: 6 }, (_, i) => row(i, { createdAt: day(i), id: `cid${i}` }));
    const baseline = build(rows.slice(0, 4)).days.map((d) => ({ day: d.day, digest: d.digest }));
    assert.deepEqual(compareWithBaseline(build(rows).days, baseline).findings, []);
    const f = compareWithBaseline(build(rows.slice(0, 2)).days, baseline).findings;
    assert.deepEqual(f.map((x) => x.code), ["DAY_MISSING", "DAY_MISSING"]);
  });
  it("warns on an id/time mismatch and a future-dated row (advisory, not tamper proof)", () => {
    const r = build([row(1), row(2, { createdAt: new Date(1_764_000_000_000 + 3 * 86_400_000) }), row(3, { createdAt: new Date(1_900_000_000_000) })]);
    assert.ok(r.warnings.some((w) => w.code === "ID_TIME_SKEW"));
    assert.ok(r.warnings.some((w) => w.code === "FUTURE_DATED"));
    assert.equal(cuidTime("not-a-cuid"), null);
  });
});

import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { AuditIntegrityVerifyDto } from "./audit-integrity.controller";

describe("E48 verify request body (DTO)", () => {
  const check = (o: unknown) => validateSync(plainToInstance(AuditIntegrityVerifyDto, o) as object, { whitelist: true }).length;
  it("accepts a list of {day, digest} and refuses malformed, empty or oversized baselines", () => {
    const ok = { baseline: [{ day: "2026-01-02", digest: "a".repeat(64) }] };
    assert.equal(check(ok), 0);
    assert.ok(check({ baseline: [] }) > 0);
    assert.ok(check({}) > 0);
    assert.ok(check({ baseline: [{ day: "02/01/2026", digest: "a".repeat(64) }] }) > 0);
    assert.ok(check({ baseline: [{ day: "2026-01-02", digest: "xyz" }] }) > 0);
    assert.ok(check({ baseline: Array.from({ length: 4001 }, () => ok.baseline[0]) }) > 0);
  });
});

describe("E48 default ON (founder order 26 Dec 2026) and kill switch", () => {
  it("is ON unless AUDIT_INTEGRITY_ENABLED is 'false'", () => {
    assert.equal(auditIntegrityEnabled({}), true);
    assert.equal(auditIntegrityEnabled({ AUDIT_INTEGRITY_ENABLED: "true" }), true);
    assert.equal(auditIntegrityEnabled({ AUDIT_INTEGRITY_ENABLED: "1" }), true);
    assert.equal(auditIntegrityEnabled({ AUDIT_INTEGRITY_ENABLED: "false" }), false);
    assert.equal(auditIntegrityEnabled({ AUDIT_INTEGRITY_ENABLED: " False " }), false);
  });
  it("no regression with the default and no digest store: the job logs a skip and never touches the database", async () => {
    const boom = new Proxy({}, { get() { throw new Error("database must not be touched"); } });
    const svc = new AuditDigestService(boom as never, boom as never);
    svc.storeFactory = () => null;
    const r = await svc.runOnce(new Date(Date.UTC(2026, 0, 6, 2, 0)));
    assert.equal(r.status, "SKIPPED_NO_STORE");
    assert.equal(r.tenants, 0);
  });
  it("the kill switch keeps the scheduler from starting a timer", () => {
    const prev = process.env.AUDIT_INTEGRITY_ENABLED;
    try {
      process.env.AUDIT_INTEGRITY_ENABLED = "false";
      const s = new AuditDigestScheduler({} as never) as unknown as { timer?: unknown; onModuleInit(): void; onModuleDestroy(): void };
      s.onModuleInit();
      assert.equal(s.timer, undefined);
      delete process.env.AUDIT_INTEGRITY_ENABLED;
      s.onModuleInit();
      assert.ok(s.timer, "default ON starts the (unref'd, five-minute) check");
      s.onModuleDestroy();
    } finally { if (prev === undefined) delete process.env.AUDIT_INTEGRITY_ENABLED; else process.env.AUDIT_INTEGRITY_ENABLED = prev; }
  });
});
