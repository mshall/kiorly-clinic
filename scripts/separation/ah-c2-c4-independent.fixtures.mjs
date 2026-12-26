// Synthetic fixtures for ah-c2-c4-independent.test.mjs. No real model names, no real data.
export const OWNERS = { Booking: 'PROVIDER', Patient: 'PLATFORM', Surgery: 'MARKETPLACE', Outbox: 'ALL', Ledger: 'PLATFORM', Newcomer: 'MARKETPLACE', Moved: 'PROVIDER' };

export const schemaOf = (names) => names.map((n) => `model ${n} {\n  id String @id\n${n === 'Patient' ? '  @@map("PatientTable")\n' : ''}}\n`).join('\n');
// Aligned: 4 non-owned for PROVIDER (Patient, Surgery, Ledger, Newcomer).
export const SCHEMA_ALIGNED = schemaOf(['Booking', 'Patient', 'Surgery', 'Outbox', 'Ledger', 'Newcomer']);
// Drift shape of the real case: same count as the claim, one model swapped on each side.
export const SCHEMA_DRIFT = SCHEMA_ALIGNED;
// A model in the schema that the owner map does not know.
export const SCHEMA_UNMAPPED = `${SCHEMA_ALIGNED}\nmodel Orphan {\n  id String @id\n}\n`;

const head = '| Model | Owner map | Class | expires_when |\n|---|---|---|---|\n';
export const CLAIM_ALIGNED = `# claim\n\n${head}| Patient | PLATFORM | transitional | owner port live |\n| Surgery | MARKETPLACE | transitional | owner port live |\n| Ledger | PLATFORM | transitional | owner port live |\n| Newcomer | MARKETPLACE | transitional | owner port live |\n`;
// 4 rows (equals the recomputed count), 3 in common: Moved is stale, Newcomer is missing.
export const CLAIM_DRIFT = `${head}| Patient | PLATFORM | transitional | owner port live |\n| Surgery | MARKETPLACE | transitional | owner port live |\n| Ledger | PLATFORM | transitional | owner port live |\n| Moved | MARKETPLACE | transitional | owner port live |\n`;
// Same models as aligned but the real ledger shape: three columns, no expiry.
export const CLAIM_NO_EXPIRY = `| Model | Owner map | Class |\n|---|---|---|\n| Patient | PLATFORM | transitional |\n| Surgery | MARKETPLACE | transitional |\n| Ledger | PLATFORM | transitional |\n| Newcomer | MARKETPLACE | transitional |\n`;

export const DIR_ZONES = { booking: 'PROVIDER', pay: 'SHARED', surgery: 'MARKETPLACE' };
export const REACH_FILES = [
  { path: 'booking/a.service.ts', text: 'class A { f() { return this.prisma.patient.findMany({}); } }' },
  { path: 'pay/b.service.ts', text: 'class B { f() { this.prisma.ledger.create({ data: {} }); return this.prisma.$queryRaw`select 1 from "Booking" b`; } }' },
  { path: 'surgery/c.service.ts', text: 'class C { f() { this.prisma.patient.count(); return (this.prisma as any).surgery.findFirst({}); } }' },
  { path: 'pay/b.service.spec.ts', text: 'it("x", () => prisma.outbox.deleteMany({}) && prisma.newcomer.count());' },
  { path: 'unknown/d.service.ts', text: 'class D { f() { return this.prisma.newcomer.findMany({}); } }' },
];
