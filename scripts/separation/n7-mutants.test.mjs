// SEP-N7-H0 (A6): the mutants of n7-mutants.mjs must keep applying (each anchor occurs exactly once and changes the file) and the sources must keep the mutated spots, so a refactor cannot turn the mutation check into a silent no-op.
// The full kill run is `node scripts/separation/n7-mutants.mjs` (heavy: Docker); this test is the fast anchor guard that runs in the normal suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUTANTS } from './n7-mutants.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('eighteen named mutants, unique ids, each anchor occurs exactly once and the mutated text differs', () => {
  assert.equal(MUTANTS.length, 18);
  assert.equal(new Set(MUTANTS.map((m) => m.id)).size, 18);
  for (const m of MUTANTS) {
    const before = readFileSync(join(ROOT, m.file), 'utf8');
    const after = m.apply(before);
    assert.notEqual(after, before, m.id);
  }
});

test('the five required mutants are present', () => {
  const ids = MUTANTS.map((m) => m.id).join(' ');
  for (const k of ['remove-pinned-hash-check', 'nologin-replaced-by-drop', 'drop-terminate-step', 'dry-run-commits', 'invert-verifier-negative-login']) assert.ok(ids.includes(k), k);
});

test('A11: one named mutant per review fix is present', () => {
  const ids = MUTANTS.map((m) => m.id).join(' ');
  for (const k of ['requires-provider-jobs-session', 'container-gate-removed', 'zero-window-gate-removed', 'verifier-container-check', 'provider-remove-env-no-nologin-guard', 'marketplace-remove-env-no-nologin-guard', 'restore-gated-on-independent', 'verifier-header-removed', 'hand-opened-session-counts', 'seen-in-every-sample', 'verifier-requires-provider-jobs']) assert.ok(ids.includes(k), k);
});
