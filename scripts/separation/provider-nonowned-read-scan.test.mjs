import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'provider-nonowned-read-scan.mjs');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pnr-scan-'));
  const w = (p, t) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), t); };
  w('vendor/kiorly-platform/dist/model-databases.json', JSON.stringify({ Booking: 'PROVIDER', Outbox: 'ALL', Patient: 'PLATFORM', Surgery: 'MARKETPLACE', Ledger: 'PLATFORM' }));
  w('apps/api/prisma/schema.prisma', `model Booking {\n  id String @id\n  patient Patient @relation(fields: [patientId], references: [id])\n  patientId String\n}\nmodel Patient {\n  id String @id\n  @@map("PatientTable")\n}\nmodel Outbox {\n  id String @id\n}\nmodel Surgery {\n  id String @id\n}\nmodel Ledger {\n  id String @id\n}\n`);
  w('apps/api/src/a.service.ts', 'export class A { async f() { await this.prisma.booking.findMany({ include: { patient: true } }); await this.prisma.surgery.create({ data: {} }); await (this.prisma as any).outbox.count(); } async g() { return this.prisma.$queryRaw`select 1 from "Ledger"`; } }\n');
  w('apps/api/src/a.service.spec.ts', 'it("x", async () => { await prisma.ledger.deleteMany({}); });\n');
  return root;
}

test('reports non-owned reads, relation includes, writes and raw SQL; ignores owned models; test-only access is separate', () => {
  const root = fixture();
  const out = path.join(root, 'out.json');
  const r = spawnSync(process.execPath, [script, '--provider', root, '--json', out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const { summary, rows } = JSON.parse(fs.readFileSync(out, 'utf8'));
  const by = Object.fromEntries(rows.map((x) => [x.model, x]));
  assert.equal(summary.models, 5);
  assert.equal(summary.ownedModels, 2);
  assert.ok(by.Patient.srcRel.length === 1, 'Patient reached through the include of Booking');
  assert.ok(by.Surgery.srcWrite.length === 1, 'Surgery written');
  assert.ok(by.Ledger.srcRaw.length === 1, 'Ledger found in raw SQL');
  assert.ok(by.Ledger.testAny.length === 1 && by.Ledger.srcRead.length === 0, 'spec access is classed as test, not src');
  assert.equal(by.Booking.owned, true);
  assert.equal(by.Outbox.owned, true);
  assert.equal(summary.nonOwnedTouchedBySrcOrLib, 3);
});

test('a provider tree without the platform ownership map fails loudly', () => {
  const r = spawnSync(process.execPath, [script, '--provider', os.tmpdir()], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
});
