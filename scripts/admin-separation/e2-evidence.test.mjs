// Structure and consistency checks for the E2 evidence file (row T5 of ADMIN_E2_PREP). Offline; run:
//   node --test scripts/admin-separation/e2-evidence.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../_docs/admin-separation');
const md = readFileSync(path.join(dir, 'ADMIN_E2_EVIDENCE_2026-12-27.md'), 'utf8');
const block = md.match(/```json e2-evidence\n([\s\S]*?)\n```/);

test('machine-readable block exists and parses', () => {
  assert.ok(block, 'json e2-evidence block missing');
  const j = JSON.parse(block[1]);
  assert.equal(j.permission, 'runtime.read');
  assert.ok(Array.isArray(j.seats) && j.seats.length >= 1);
  assert.deepEqual([...j.seats].sort(), [...new Set(j.seats)].sort(), 'no duplicate seats');
});

test('seat list is minimal: platform owner seats only, no product, finance, support, growth, department or Business seat', () => {
  const j = JSON.parse(block[1]);
  assert.deepEqual(j.seats, ['platform_owner', 'super_admin']);
  for (const s of j.seats) assert.ok(!/marketplace|business|finance|support|growth|ops_admin|department/.test(s), s);
});

test('every PR row carries repo, number, state, 8-hex head and an evidence label; no row claims MET or DEPLOYED', () => {
  const j = JSON.parse(block[1]);
  assert.ok(j.prs.length >= 6);
  for (const p of j.prs) {
    assert.match(p.repo, /^(backend-components|marketplace)$/);
    assert.ok(Number.isInteger(p.number));
    assert.match(p.state, /^(MERGED|OPEN)$/);
    assert.match(p.head, /^[0-9a-f]{8}$/);
    assert.match(p.label, /^(CODE-READ|STATIC)$/, 'PR rows are read live with gh, never UNVERIFIED');
    if (p.state === 'MERGED') { assert.match(p.merge, /^[0-9a-f]{8}$/); assert.notEqual(p.head, p.merge, `PR ${p.number}: head equals merge commit`); }
  }
  assert.match(j.asOf, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/, 'asOf timestamp required for open-PR heads');
  assert.ok(!/not read with `?gh`?/i.test(md), 'no "not read with gh" marker');
  const body = md.replace(/Nothing here marks[^.]*\./, '');
  assert.ok(!/\bMET\b|\bDEPLOYED\b/.test(body), 'no MET or DEPLOYED claim');
});

test('a "Not verified" section exists and the file stays public-safe', () => {
  assert.match(md, /^## Not verified/m);
  assert.ok(!/AKIA[0-9A-Z]{12}|BEGIN (RSA )?PRIVATE KEY|password\s*[:=]/i.test(md));
});
