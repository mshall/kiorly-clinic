import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  MUTATIONS, applyMutation, checkOwnership, compare, effectiveConsent, main, privacyScan, revocationScenario, runSelfTest, snapshot,
} from './identity-consent-reconcile.mjs';
import {
  COUNTS, DEFAULT_SEED, cloneDataset, generateDataset, loadModels, mergeDatabases, splitDataset,
} from './identity-consent-seed.mjs';

const models = loadModels();
const ds = generateDataset({ seed: DEFAULT_SEED, models });
const base = snapshot(ds, { models });
const SCRIPT = fileURLToPath(new URL('./identity-consent-reconcile.mjs', import.meta.url));

test('fixture lists 38 models: 30 PLATFORM, 5 MARKETPLACE, 3 PROVIDER, each name once (P1)', () => {
  const by = (o) => models.models.filter((m) => m.owner === o).length;
  assert.deepEqual([by('PLATFORM'), by('MARKETPLACE'), by('PROVIDER')], [30, 5, 3]);
  assert.equal(new Set(models.models.map((m) => m.name)).size, 38);
  assert.equal(models.expectedCounts.total, 38);
  assert.match(models.source.fileSha256, /^[0-9a-f]{64}$/);
  assert.match(models.fixtureSha256, /^[0-9a-f]{64}$/);
});

test('seed: same seed identical, other seed differs, plan shape holds', () => {
  assert.deepEqual(generateDataset({ seed: 5 }), generateDataset({ seed: 5 }));
  assert.notDeepEqual(generateDataset({ seed: 5 }).tables.ConsentRecord, generateDataset({ seed: 6 }).tables.ConsentRecord);
  assert.equal(ds.tables.PatientProfile.length, 200);
  assert.equal(ds.tables.Dependant.length, 40);
  assert.equal(ds.tables.IdentityMapping.length, 20);
  assert.equal(ds.tables.IdentityRelationship.length, 20);
  assert.equal(ds.tables.CareFamilyGrant.length, 10);
  assert.equal(ds.tables.ReplicaRecord.length, 60);
  assert.equal(new Set(ds.tables.PatientProfile.map((r) => r.tenantId)).size, 3);
  const per = new Map();
  for (const r of ds.tables.ConsentRecord) per.set(r.sub, (per.get(r.sub) ?? 0) + 1);
  assert.ok([...per.values()].every((n) => n >= 3 && n <= 7));
  assert.ok(ds.tables.ConsentRecord.filter((r) => r.id.startsWith('cr-tie-')).length === 2 * COUNTS.tiePairs);
});

test('baseline snapshot is clean and two seeded runs are byte-identical (T10a)', () => {
  const again = snapshot(generateDataset({ seed: DEFAULT_SEED }), { models });
  assert.equal(JSON.stringify(base), JSON.stringify(again));
  const res = compare(base, again);
  assert.equal(res.verdict, 'PASS');
  assert.deepEqual([res.digestDifferences, res.effectiveConsentDifferences, res.rowsLost, res.rowsDuplicated, res.failures.length, res.baselineFailures.length], [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(base.checks.p1, { expected: 38, present: 38, missing: [], extra: [] });
});

test('seed has at least 10 revoked-after-grant pairs and 5 tie pairs the tie-break decides', () => {
  const eff = effectiveConsent(ds.tables.ConsentRecord);
  const pairs = ds.tables.ConsentRecord.filter((r) => r.purpose === 'PROVIDER_SHARING' && r.granted === false && Number(r.createdAt.slice(0, 4)) >= 2026).length;
  assert.ok(pairs >= COUNTS.revokedAfterGrant);
  const key = (e) => `${e.sub}|${e.purpose}`;
  const differing = (rows) => {
    const m = new Map(effectiveConsent(rows, { tieBreak: false }).map((e) => [key(e), e.granted]));
    return eff.filter((e) => m.get(key(e)) !== e.granted).length;
  };
  assert.equal(differing(ds.tables.ConsentRecord), 3, 'last-row-wins without the (createdAt, id) tie-break disagrees on 3 of 5 tie pairs');
  assert.equal(differing([...ds.tables.ConsentRecord].reverse()), 2, 'first-row-wins disagrees on the other 2');
});

test('effective consent: latest by createdAt, then id', () => {
  const rows = [
    { id: 'a', sub: 's', purpose: 'p', granted: true, version: 1, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'c', sub: 's', purpose: 'p', granted: false, version: 2, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'b', sub: 's', purpose: 'p', granted: true, version: 3, createdAt: '2026-01-01T00:00:00.000Z' },
    { id: 'z', sub: 't', purpose: 'p', granted: true, version: 1, createdAt: '2026-01-02T00:00:00.000Z' },
    { id: 'y', sub: 't', purpose: 'p', granted: false, version: 1, createdAt: '2026-01-03T00:00:00.000Z' },
  ];
  const e = effectiveConsent(rows);
  assert.deepEqual(e.find((x) => x.sub === 's'), { sub: 's', purpose: 'p', granted: false, version: 2 });
  assert.equal(e.find((x) => x.sub === 't').granted, false);
});

// P11: each of the 8 mutations must turn the compare red; the unmutated copy stays green.
const EXPECTED_RED = {
  'delete-consent-row': (r) => r.digestDifferences >= 1 && r.rowsLost === 1,
  'duplicate-mapping-row': (r) => r.digestDifferences >= 1 && r.rowsDuplicated === 1,
  'flip-latest-granted': (r) => r.effectiveConsentDifferences >= 1,
  'move-row-tenant': (r) => r.digestDifferences >= 2,
  'remove-replica': (r) => r.failures.some((f) => f.check === 'P5' && f.kind === 'sourceWithoutReplica'),
  'change-replica-payload': (r) => r.failures.some((f) => f.check === 'P5' && f.kind === 'payloadMismatch'),
  'swap-tie-ids': (r) => r.effectiveConsentDifferences === 1 && r.digestDifferences >= 1,
  'resurrect-older-grant': (r) => r.effectiveConsentDifferences >= 1 && r.failures.some((f) => f.kind === 'staleRevokedLinks'),
};
for (const name of MUTATIONS) {
  test(`mutation ${name} turns the compare red`, () => {
    const res = compare(base, snapshot(applyMutation(ds, name), { models }));
    assert.equal(res.verdict, 'FAIL');
    assert.ok(EXPECTED_RED[name](res), JSON.stringify({ name, ...res, differences: res.differences.length }));
  });
}

test('there are exactly 8 mutations and the unmutated clone stays green (P11)', () => {
  assert.equal(MUTATIONS.length, 8);
  assert.deepEqual(Object.keys(EXPECTED_RED).sort(), [...MUTATIONS].sort());
  assert.equal(compare(base, snapshot(cloneDataset(ds), { models })).verdict, 'PASS');
});

test('mutations never touch the input dataset', () => {
  const before = JSON.stringify(ds);
  for (const m of MUTATIONS) applyMutation(ds, m);
  assert.equal(JSON.stringify(ds), before);
  assert.throws(() => applyMutation(ds, 'nope'), /unknown mutation/);
});

test('tie-break swap changes no count and no grantedFalse total, only the effective answer', () => {
  const after = snapshot(applyMutation(ds, 'swap-tie-ids'), { models });
  assert.equal(after.tables.ConsentRecord.count, base.tables.ConsentRecord.count);
  assert.equal(after.consentRowsGrantedFalse, base.consentRowsGrantedFalse);
  assert.notEqual(after.effectiveConsent.grantedFalse, base.effectiveConsent.grantedFalse);
});

test('resurrected grant keeps row count and grantedFalse rows, flips effective consent', () => {
  const after = snapshot(applyMutation(ds, 'resurrect-older-grant'), { models });
  assert.equal(after.consentRowsGrantedFalse, base.consentRowsGrantedFalse);
  assert.equal(after.effectiveConsent.grantedFalse, base.effectiveConsent.grantedFalse - 1);
  assert.equal(after.checks.p6.staleRevokedLinks, 1);
});

test('P1: a manifest model missing from the data is reported (exit 2 material) and an extra table is flagged', () => {
  const cut = cloneDataset(ds); delete cut.tables.IdentityMapping; cut.tables.SomethingElse = [];
  const s = snapshot(cut, { models });
  assert.deepEqual(s.checks.p1.missing, ['IdentityMapping']);
  assert.deepEqual(s.checks.p1.extra, ['SomethingElse']);
  assert.equal(compare(base, s).verdict, 'FAIL');
});

test('P2: split into three owned-only databases is clean, merges back to the same digests (T10b shape)', () => {
  const split = splitDataset(ds, models);
  const own = checkOwnership(split, models);
  assert.deepEqual([own.ok, own.presentInNonOwner, own.absentFromOwner], [true, 0, 0]);
  assert.equal(compare(base, snapshot(mergeDatabases(split), { models })).verdict, 'PASS');
  const bad = splitDataset(ds, models); bad.MARKETPLACE.tables.ConsentRecord = [];
  const res = checkOwnership(bad, models);
  assert.equal(res.ok, false); assert.deepEqual(res.misplaced, [{ model: 'ConsentRecord', foundIn: 'MARKETPLACE' }]);
});

test('P5: a replica field outside the port contract is counted', () => {
  const x = cloneDataset(ds); x.tables.ReplicaRecord[0].payload.extraField = 'x';
  assert.equal(snapshot(x, { models }).checks.p5.fieldsOutsideContract, 1);
  const y = cloneDataset(ds); y.tables.ReplicaRecord[1].sourceId = 'gone';
  assert.equal(snapshot(y, { models }).checks.p5.replicaWithoutSource, 1);
  const z = cloneDataset(ds); z.tables.ReplicaRecord[2].version = 99;
  assert.equal(snapshot(z, { models }).checks.p5.versionMismatch, 1);
});

test('P6: orphan rows are counted', () => {
  const x = cloneDataset(ds); x.tables.IdentityMapping[0].sub = 'syn-sub-9999';
  assert.equal(snapshot(x, { models }).checks.p6.orphanRows, 1);
});

test('P10: revocation reaches both consumers (SIMULATED clock); a consumer that drops the event is caught', () => {
  const ok = revocationScenario(ds);
  assert.deepEqual([ok.status, ok.clock, ok.staleReads, ok.perConsumer.provider.reads, ok.perConsumer.marketplace.reads], ['PASS', 'SIMULATED', 0, 200, 200]);
  const deaf = { name: 'provider', read: () => true };
  const bad = revocationScenario(ds, { consumers: [deaf] });
  assert.equal(bad.status, 'FAIL'); assert.equal(bad.staleReads, 200);
});

test('P12: output holds no subject id, name, phone or credential-shaped string; the scan catches each', () => {
  const text = JSON.stringify(runSelfTest());
  assert.equal(privacyScan(text, ds).total, 0);
  assert.equal(privacyScan(`x ${ds.tables.PatientProfile[3].id}`, ds).subjectIds, 1);
  assert.equal(privacyScan(ds.tables.PatientProfile[4].name, ds).names, 1);
  assert.equal(privacyScan(ds.tables.PatientProfile[5].phone, ds).phones, 1);
  assert.equal(privacyScan('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0', ds).credentialShaped, 1);
  assert.equal(privacyScan('password: hunter2', ds).credentialShaped, 1);
  assert.equal(JSON.stringify(base).includes('syn-sub-'), false);
});

test('report is honest: FIXTURE_TESTED only, criterion 10 UNVERIFIED, never MET, NOT_RUN where nothing ran', () => {
  const r = runSelfTest();
  assert.equal(r.status.selfTest, 'PASS');
  assert.equal(r.status.evidenceLabel, 'FIXTURE_TESTED');
  assert.equal(r.status.criterion10, 'UNVERIFIED');
  assert.deepEqual([r.status.realDatabaseRun, r.status.splitRehearsalOnScratchDatabases, r.status.testWindow], ['NOT_RUN', 'NOT_RUN', 'NOT_RUN']);
  for (const id of ['P7', 'P8', 'P9']) assert.equal(r.checks[id].status, 'NOT_RUN');
  assert.deepEqual([r.checks.P11.mutationsRed, r.checks.P11.mutationsTotal, r.checks.P11.unmutatedGreen], [8, 8, 1]);
  const text = JSON.stringify(r);
  assert.equal(/"(criterion10|status)":\s*"MET"/.test(text), false);
  assert.equal(/\bMET\b/.test(text.replace(/is not MET|never marks it MET/g, '')), false);
  assert.ok(r.nonClaims.length >= 4);
  assert.equal(JSON.stringify(r), JSON.stringify(runSelfTest()), 'two runs on the same seed are identical');
});

test('self-test goes FAIL, not green, when the compare is blind to the mutations', () => {
  const blind = (a) => compare(a, a);
  const r = runSelfTest({ compareFn: blind });
  assert.equal(r.checks.P11.mutationsRed, 0);
  assert.equal(r.checks.P11.status, 'FAIL');
  assert.equal(r.status.selfTest, 'FAIL');
  assert.equal(r.status.evidenceLabel, 'UNVERIFIED');
  assert.equal(main(['selftest'], { out() {}, err() {} }), 0);
});

test('CLI: selftest exit 0; snapshot then compare equal exit 0, mutated exit 1; bad usage exit 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'icr-'));
  try {
    const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });
    assert.equal(run('selftest').status, 0);
    const before = join(dir, 'before.json'); const after = join(dir, 'after.json'); const mut = join(dir, 'mut.json');
    assert.equal(run('snapshot', '--out', before).status, 0);
    assert.equal(run('snapshot', '--out', after).status, 0);
    assert.equal(run('compare', before, after).status, 0);
    writeFileSync(mut, JSON.stringify(snapshot(applyMutation(ds, 'swap-tie-ids'), { models })));
    const red = run('compare', before, mut);
    assert.equal(red.status, 1);
    assert.equal(JSON.parse(red.stdout).verdict, 'FAIL');
    assert.equal(run('compare', before).status, 2);
    assert.equal(run('compare', before, join(dir, 'nope.json')).status, 2);
    assert.equal(run('frobnicate').status, 2);
    assert.equal(run('selftest', '--seed', 'abc').status, 2);
    const cut = cloneDataset(ds); delete cut.tables.ConsentRecord;
    writeFileSync(mut, JSON.stringify(snapshot(cut, { models })));
    assert.equal(run('compare', before, mut).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('main() reports usage errors without throwing', () => {
  const out = []; const err = [];
  assert.equal(main([], { out: (s) => out.push(s), err: (s) => err.push(s) }), 2);
  assert.match(err.join(''), /usage/);
});

test('the harness and seed import nothing that reaches a network or a database', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['identity-consent-reconcile.mjs', 'identity-consent-seed.mjs']) {
    const src = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
    const imports = [...src.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
    assert.ok(imports.every((i) => i.startsWith('node:') || i.startsWith('./')), `${f}: ${imports}`);
    assert.equal(/\b(fetch|http|https|net|pg|aws-sdk|child_process)\b/.test(imports.join(' ')), false);
    assert.equal(new RegExp(['_private', 'findings'].join('-')).test(src), false);
  }
});
