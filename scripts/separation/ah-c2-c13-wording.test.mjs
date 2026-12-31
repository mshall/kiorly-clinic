// Q-830 (R2 ruling, 300 s TEST ceiling, review PASS): row 13 of the AH-C2 manifest no longer carries the proposal wording.
// Thresholds and check values are unchanged; the wording change makes no criterion MET. FIXTURE_TESTED only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
const row13 = manifest.rows.find((r) => r.id === 13);

test('row 13 threshold text has no PROPOSAL wording and states the ruled TEST ceiling', () => {
  assert.doesNotMatch(row13.threshold.text, /PROPOSAL|coordinator states the target/i);
  assert.match(row13.threshold.text, /RTO at most 300 s per TEST database/);
});

test('row 13 check values are unchanged (3 databases equal, restore RTO at most 300 s)', () => {
  assert.deepEqual(row13.threshold.checks, [
    { metric: 'databases_equal', op: '==', value: 3 },
    { metric: 'restore_rto_seconds', op: '<=', value: 300 },
  ]);
});

test('row 13 stays unclaimed: no evidence; verifiers are named only (no review record)', () => {
  assert.deepEqual(row13.evidence, []);
  assert.equal(new Set(row13.verifiers.map((v) => v.agent)).size, 2);
});
