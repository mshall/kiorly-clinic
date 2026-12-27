#!/usr/bin/env node
// AH-C2 criterion 9 fixture: prints SQL that loads a SYNTHETIC money dataset into a throwaway scratch PostgreSQL (the 14 money tables of
// payment-ledger-baseline.mjs), so the dump-restore drill can be reproduced by anyone without real data. It never connects anywhere; pipe the
// output into YOUR OWN scratch container:
//   node scripts/separation/payment-ledger-db-fixture.mjs | docker exec -i <scratch> psql -U postgres -v ON_ERROR_STOP=1
//   node scripts/separation/payment-ledger-db-fixture.mjs --seed 7 --intents 5000   (deterministic larger set, e.g. to exercise the output cap)
// Synthetic only: pattern-generated ids (pay_N, tx_N, clinic_N), fixed currencies and statuses, a seeded PRNG for amounts. Same seed, same bytes.
// Tables are plain text and bigint columns (NOT the Prisma schema); the real column types stay UNVERIFIED until a TEST-copy run.
import { pathToFileURL } from 'node:url';
import { MONEY_TABLES, TABLE_NAMES, fixtureInput } from './payment-ledger-baseline.mjs';

export const DEFAULT_SEED = 20271227;
export const MAX_INTENTS = 200000;

/** mulberry32: small deterministic PRNG, no dependency, no Math.random. */
export function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const emptyInput = () => {
  const input = {};
  for (const n of TABLE_NAMES) {
    const s = MONEY_TABLES[n];
    input[n] = { columns: [...new Set([...s.sums, 'id', s.status, s.currency, s.tenant, s.idem].filter(Boolean))], rows: [] };
  }
  input.LedgerEntry.columns.push('txId', 'account');
  return input;
};

/** Deterministic synthetic input in the shape of `fixtureInput()`: balanced double entry, unique idempotency keys. */
export function generateMoneyInput({ seed = DEFAULT_SEED, intents = 12 } = {}) {
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Error('seed must be a non-negative safe integer');
  if (!Number.isSafeInteger(intents) || intents < 1 || intents > MAX_INTENTS) throw new Error(`intents must be an integer from 1 to ${MAX_INTENTS}`);
  const rnd = prng(seed);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const input = emptyInput();
  for (let i = 0; i < intents; i++) {
    const currency = pick(['EGP', 'EGP', 'USD']);
    const amount = 1000 + Math.floor(rnd() * 900000);
    const clinicId = `clinic_${i % 7}`;
    input.PaymentIntent.rows.push({ id: `pay_${i}`, clinicId, amountMinor: amount, refundedMinor: rnd() < 0.2 ? Math.floor(amount / 10) : 0, feeMinor: Math.floor(amount / 100), rewardMinor: 0, currency, status: pick(['CAPTURED', 'CREATED', 'REFUNDED']) });
    input.LedgerTx.rows.push({ id: `tx_${i}`, idempotencyKey: `idem_${i}`, kind: pick(['CAPTURE', 'REFUND']), clinicId });
    input.LedgerEntry.rows.push({ id: `e_${i}_d`, txId: `tx_${i}`, account: 'psp', debitMinor: amount, creditMinor: 0, currency });
    input.LedgerEntry.rows.push({ id: `e_${i}_c`, txId: `tx_${i}`, account: 'clinic', debitMinor: 0, creditMinor: amount, currency });
    if (rnd() < 0.25) input.Refund.rows.push({ id: `rf_${i}`, paymentId: `pay_${i}`, amountMinor: Math.floor(amount / 10), status: 'SETTLED', idempotencyKey: `rfidem_${i}` });
  }
  return input;
}

const lit = (v) => (v === undefined || v === null ? 'NULL' : typeof v === 'number' || typeof v === 'bigint' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);

/** SQL for an input shaped like `fixtureInput()`. Default input is the committed 51-row fixture. Sum columns are bigint, all others text. */
export function buildFixtureSql({ input = fixtureInput() } = {}) {
  const out = ['BEGIN;'];
  const names = TABLE_NAMES.map((n) => `'${n}'`).join(',');
  out.push(`DO $money$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN (${names})) THEN RAISE EXCEPTION 'money fixture: this scratch database already holds money tables; use a fresh container or run: DROP SCHEMA public CASCADE; CREATE SCHEMA public;'; END IF; END $money$;`);
  for (const name of TABLE_NAMES) {
    const t = input[name];
    if (!t) continue;
    const sums = new Set(MONEY_TABLES[name].sums);
    const cols = [...new Set(t.columns)];
    out.push(`CREATE TABLE public."${name}" (${cols.map((c) => `"${c}" ${sums.has(c) ? 'bigint' : 'text'}`).join(', ')});`);
    for (const r of t.rows) out.push(`INSERT INTO public."${name}" (${cols.map((c) => `"${c}"`).join(',')}) VALUES (${cols.map((c) => lit(r[c])).join(',')});`);
  }
  out.push('COMMIT;');
  return out.join('\n');
}

function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const num = (n, d) => { const v = arg(n); if (v === undefined) return d; if (!/^\d+$/.test(v)) throw new Error(`${n} needs a non-negative integer`); return Number(v); };
  try {
    const seed = num('--seed', undefined), intents = num('--intents', undefined);
    const input = seed === undefined && intents === undefined ? fixtureInput() : generateMoneyInput({ seed: seed ?? DEFAULT_SEED, intents: intents ?? 12 });
    process.stdout.write(`${buildFixtureSql({ input })}\n`);
    return 0;
  } catch (e) { console.error(String(e.message)); return 2; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { process.exitCode = main(process.argv.slice(2)); } // exitCode, not exit(): lets a piped stdout drain
