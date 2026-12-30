// H0 pre-freeze: the four AH-C2 open definitions (D-a C07 threshold, D-b C07 LOCAL evidence class A, D-c C13 RTO, D-d "current" = frozen candidate SHA)
// are in the manifest rows 7, 11, 13. FIXTURE_TESTED only: no candidate SHA is set, no evidence is written, no criterion is MET.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
const row = (id) => manifest.rows.find((r) => r.id === id);

test('no candidate SHA is set and no definition row carries evidence or verifiers', () => {
  for (const [k, v] of Object.entries(manifest.candidate.repos)) assert.equal(v.sha, null, `${k} sha stays null until H0`);
  for (const id of [7, 11, 13]) {
    assert.deepEqual(row(id).evidence, [], `row ${id} evidence`);
    assert.deepEqual(row(id).verifiers, [], `row ${id} verifiers`);
  }
});

test('C07 (D-a, D-b): documented-exception gate on 4 databases, ceilings stated, per-repo enforcement not overclaimed, LOCAL class A record defined', () => {
  const r = row(7);
  assert.equal(r.blocker, null);
  assert.match(r.threshold.text, /4 of 4 databases/);
  assert.match(r.threshold.text, /79 statements, 32 documented DROP TABLE/);
  assert.match(r.threshold.text, /Q-495 OPEN/);
  assert.doesNotMatch(r.threshold.text, /hash-pinned, expiring exceptions with named ceilings/);
  assert.deepEqual(r.threshold.checks.map((c) => [c.metric, c.op, c.value]), [
    ['databases_checked', '==', 4],
    ['documented_exception_gate_nonzero_exits', '==', 0],
    ['raw_migrate_diff_nonzero_exits', '==', 4],
    ['documented_exception_statements', '==', 79],
    ['documented_drop_tables', '==', 32],
    ['undocumented_drift_statements', '==', 0],
    ['undocumented_drift_tables', '==', 0],
    ['services_booted', '>=', 3],
    ['upgrade_paths_checked', '>=', 1],
  ]);
  assert.match(r.evidenceSource, /ah-c2-evidence-record\/1/);
  assert.match(r.evidenceSource, /environment LOCAL, kind MEASURED/);
  assert.match(r.evidenceSource, /never LOCAL_VERIFIED/);
});

test('C11 (D-d): "current" is the frozen candidate head, not a named old SHA', () => {
  const r = row(11);
  assert.equal(r.blocker, null);
  assert.match(r.threshold.text, /candidate\.repos\.provider-services\.sha/);
  assert.match(r.threshold.text, /candidate\.repos\.marketplace\.sha/);
  assert.match(r.knownGap, /H0-frozen/);
});

test('C13 (D-c): RTO 300 s per TEST database, measured to the exit of restore-verify', () => {
  const r = row(13);
  assert.equal(r.blocker, null);
  assert.match(r.threshold.text, /RTO at most 300 s per TEST database, measured from restore start to the exit of restore-verify\.mjs/);
});
