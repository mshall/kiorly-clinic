// H0 pre-freeze: the four AH-C2 open definitions (D-a C07 threshold, D-b C07 LOCAL evidence class A, D-c C13 RTO, D-d "current" = frozen candidate SHA)
// are in the manifest rows 7, 11, 13. FIXTURE_TESTED only: no candidate SHA is set, no evidence is written, no criterion is MET.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json'), 'utf8'));
const row = (id) => manifest.rows.find((r) => r.id === id);
// H1 (after the C07 registration 05711295d): row 7 may carry exactly ONE evidence pointer, a C07 record (any registration round, e.g. h0, h1, h2;
// the name is not hardcoded so a re-registration does not break this test) with a 64-hex sha256 that equals the sha256 of that file on disk;
// rows 11 and 13 stay empty in every state, and any other pointer on row 7 is still refused (the returned value then differs from []).
const C07_FILE_RE = /^evidence\/c7-fresh-install-upgrade-\d{8}h\d+\.json$/;
const sha256OfEvidence = (file) => createHash('sha256').update(readFileSync(join(HERE, '..', '..', '_docs', 'separation', file))).digest('hex');
const evidenceOf = (id) => {
  const ev = row(id).evidence;
  if (id === 7 && Array.isArray(ev) && ev.length === 1 && C07_FILE_RE.test(String(ev[0].file)) && /^[0-9a-f]{64}$/.test(String(ev[0].sha256)) && ev[0].sha256 === sha256OfEvidence(ev[0].file) && Object.keys(ev[0]).length === 2) return [];
  return ev;
};

test('candidate SHA state follows the manifest (null before H0, fixed 40-hex heads after the H0 registration); no definition row (7, 11, 13) carries evidence and each names two distinct verifiers', () => {
  const registered = Object.values(manifest.candidate.repos).some((v) => v.sha);
  for (const [k, v] of Object.entries(manifest.candidate.repos)) {
    if (registered) assert.match(String(v.sha), /^[0-9a-f]{40}$/, `${k} sha is a fixed 40-hex head after H0`);
    else assert.equal(v.sha, null, `${k} sha stays null until H0`);
  }
  // Q-1058 L1: no self-fulfilling "pre-H0 copy" here (the genuine pre-H0 negative case runs the verifier on a nulled-heads manifest copy in
  // ah-c2-verify.test.mjs). Rows 7, 11 and 13 carry no evidence in EITHER state (before and after the H0 registration) and name two verifiers.
  for (const id of [7, 11, 13]) {
    assert.deepEqual(evidenceOf(id), [], `row ${id} evidence`);
    // Pre-H0 manifest PR (31 Dec): verifiers are named (who will verify), never records; two distinct non-author agents per row.
    assert.equal(new Set(row(id).verifiers.map((v) => v.agent)).size, 2, `row ${id} names two distinct verifiers`);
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

// ---------------------------------------------------------------- Q-901 (reviews 236/237, finding M2): pin the decision data, not only the wording
// The machine-relevant fields of rows 7, 11 and 13 are asserted in readable form, and the three rows are pinned in full
// (`fixtures/ah-c2-rows-7-11-13.pin.json`, every field and every sentence), so an edit to any check, environment, kind,
// repository, verifier floor, flag or sentence fails here. A reviewed change updates the pin in the same PR.
const PIN = JSON.parse(readFileSync(join(HERE, 'fixtures', 'ah-c2-rows-7-11-13.pin.json'), 'utf8'));

test('C07 decision data: kinds, environments, repositories, floor and flags', () => {
  const r = row(7);
  assert.equal(r.risk, 3);
  assert.deepEqual(r.requiredEvidenceKinds, ['MEASURED', 'FIXTURE_TESTED']);
  assert.deepEqual(r.allowedEnvironments, ['LOCAL', 'TEST']);
  assert.deepEqual(r.applicableRepos, ['clinic', 'marketplace', 'provider-services']);
  assert.deepEqual(r.verifierRequirement, { minVerifiers: 2, minForeignFamily: 1 });
  assert.equal(r.reducedIndependence, false);
  assert.equal(r.founderGate, false);
});

test('C11 (D-d) decision data: both checks, TEST only, MEASURED or DEPLOYED, Marketplace and provider-services', () => {
  const r = row(11);
  assert.equal(r.risk, 3);
  assert.deepEqual(r.threshold.checks, [
    { metric: 'other_service_non200_samples', op: '==', value: 0 },
    { metric: 'provider_outage_seconds_max', op: '<=', value: 10 },
  ]);
  assert.deepEqual(r.requiredEvidenceKinds, ['MEASURED', 'DEPLOYED']);
  assert.deepEqual(r.allowedEnvironments, ['TEST']);
  assert.deepEqual(r.applicableRepos, ['marketplace', 'provider-services']);
  assert.deepEqual(r.verifierRequirement, { minVerifiers: 2, minForeignFamily: 1 });
  assert.equal(r.reducedIndependence, false);
  assert.equal(r.founderGate, false);
});

test('C13 (D-c) decision data: both checks, TEST only, MEASURED, three repositories', () => {
  const r = row(13);
  assert.equal(r.risk, 3);
  assert.deepEqual(r.threshold.checks, [
    { metric: 'databases_equal', op: '==', value: 3 },
    { metric: 'restore_rto_seconds', op: '<=', value: 300 },
  ]);
  assert.deepEqual(r.requiredEvidenceKinds, ['MEASURED']);
  assert.deepEqual(r.allowedEnvironments, ['TEST']);
  assert.deepEqual(r.applicableRepos, ['clinic', 'marketplace', 'provider-services']);
  assert.deepEqual(r.verifierRequirement, { minVerifiers: 2, minForeignFamily: 1 });
  assert.equal(r.reducedIndependence, false);
  assert.equal(r.founderGate, false);
});

test('C07 wording that carries a number or a clause: per-repo ceilings, class G, per-repo enforcement, every D-b clause', () => {
  const t = row(7).threshold.text;
  for (const part of ['Clinic 20/6', 'Provider 34/15', 'Marketplace 1/0', 'kernel 24/11', '0 undocumented drift statements and 0 undocumented drift tables', 'services boot; fresh install and upgrade both measured',
    'any widening or any DROP TABLE is founder class G', 'pinned exact values (checks == 79 and == 32)', 'Provider gate has ceiling, pinned digest, expiry and CODEOWNERS',
    'Clinic gate has ceiling 20, pinned digest and expiry but no CODEOWNERS coverage', 'owner, reason, removal condition and exact-set equality only']) assert.ok(t.includes(part), part);
  const e = row(7).evidenceSource;
  for (const part of ['stamped by the stampRecord function of ah-c2-record-provenance.mjs', 'no stamping command exists yet', 'at least 3 runs per database on all 4 databases', 'skipped 0', 'no restored dump', 'no TEST or LIVE contact', 'a FIXTURE_TESTED entry may only supplement and must also be environment LOCAL',
    'fresh empty scratch PostgreSQL per run built by migrate deploy from checkouts at the candidate SHAs', 'shaSet for clinic, marketplace and provider-services equal to the candidate heads', 'no evidenceClass key']) assert.ok(e.includes(part), part);
  const g = row(7).knownGap;
  for (const part of ['class C under V22.5-D9', 'no DROP TABLE authorised, no widening', 'Q-495', 'UNVERIFIED', 'evidence must be re-measured at the frozen heads']) assert.ok(g.includes(part), part);
});

test('C11 and C13 wording that carries a clause', () => {
  const t = row(11).threshold.text;
  for (const part of ['other service 100% of probe samples 200', 'Provider outage at most 10 s', 'and still the remote main at verification (open definition D-d)', '5ddaa42d or c1063c65 are not C11 evidence']) assert.ok(t.includes(part), part);
  assert.ok(row(11).knownGap.includes('no restarts under load'));
  assert.ok(row(13).threshold.text.startsWith('3 of 3 databases equal; '));
  assert.ok(row(13).threshold.text.endsWith('(ruling R2, 28 Dec)'));
  assert.ok(row(13).knownGap.includes('is not a gap'));
});

for (const id of [7, 11, 13]) {
  test(`row ${id} equals its full pin (every field and sentence)`, () => {
    assert.deepEqual({ ...row(id), evidence: evidenceOf(id) }, PIN[id]);
  });
}
