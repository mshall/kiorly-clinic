import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateV21Entry } from '../tools/v21-entry-record.mjs';

const NOW = new Date('2026-12-25T12:00:00Z');
const sha = (c) => c.repeat(40), dg = (c) => `sha256:${c.repeat(64)}`;
const ev = (kind = 'REAL_TEST') => ({ kind, url: 'https://example.invalid/run/1', timestampUtc: '2026-12-25T10:00:00Z', repoShas: { marketplace: sha('a'), provider: sha('b') } });
const good = () => ({
  conditions: {
    P1: { status: 'MET', evidence: [ev('CI_VERIFIED')] },
    P2: { status: 'MET', evidence: [ev('CI_VERIFIED')], counts: { R1: 0, R2: 0, R3: 0, R4: 0, R5: 0, R6: 0 }, inflightEntries: 0, suppressionOrScannerWeakening: false, scannerVersion: 'scanner@1' },
    P3: { status: 'MET', evidence: [ev()] },
    P4: { status: 'MET', evidence: [ev()], digests: { marketplace: dg('1'), provider: dg('2') }, runtimeIds: { marketplace: 'rt-m', provider: 'rt-p' },
      drills: { marketplaceOffline: 'PASS', providerOutage: 'PASS', recovery: 'PASS', independentDeploy: 'PASS', independentRollback: 'PASS' } },
  },
  p5: { verdict: 'MET', approver: 'role:coordinator', scannerVersion: 'scanner@1', timestampUtc: '2026-12-25T11:00:00Z', evidenceLinks: ['https://example.invalid/e'], branchRevisions: { marketplace: sha('a'), provider: sha('b') } },
});
const cur = () => ({ heads: { marketplace: sha('a'), provider: sha('b') }, fingerprints: {}, contractVersions: {} });
const codes = (r) => r.reasons.map((x) => x.code);

test('a complete current record is MET', () => assert.equal(evaluateV21Entry(good(), cur(), NOW).verdict, 'MET'));
test('empty record is NOT_MET with every condition missing', () => {
  const r = evaluateV21Entry({}, cur(), NOW);
  assert.equal(r.verdict, 'NOT_MET');
  assert.equal(codes(r).filter((c) => c === 'MISSING_CONDITION').length, 4);
});
test('no current observation fails closed', () => assert.ok(codes(evaluateV21Entry(good(), null, NOW)).includes('NO_CURRENT_OBSERVATION')));

const MUTATIONS = {
  'declared PARTIAL': [(r) => { r.conditions.P1.status = 'PARTIAL'; }, 'NOT_DECLARED_MET'],
  'simulated only': [(r) => { r.conditions.P3.evidence = [{ ...ev(), simulated: true }]; }, 'NO_REAL_EVIDENCE'],
  'local rehearsal only': [(r) => { r.conditions.P3.evidence = [{ ...ev(), localRehearsal: true }]; }, 'NO_REAL_EVIDENCE'],
  'fixture evidence for P4': [(r) => { r.conditions.P4.evidence = [ev('FIXTURE_TESTED')]; }, 'NO_REAL_EVIDENCE'],
  'CI evidence alone for P4': [(r) => { r.conditions.P4.evidence = [ev('CI_VERIFIED')]; }, 'NO_REAL_EVIDENCE'],
  'stale sha': [(r) => { r.conditions.P1.evidence[0].repoShas.marketplace = sha('c'); }, 'REPO_SHA_CHANGED'],
  'too old': [(r) => { r.conditions.P3.evidence[0].timestampUtc = '2026-12-01T00:00:00Z'; }, 'EVIDENCE_TOO_OLD'],
  'short sha': [(r) => { r.conditions.P1.evidence[0].repoShas.marketplace = 'abc123'; }, 'BAD_SHA'],
  'release set mismatch': [(r) => { r.conditions.P3.evidence[0].repoShas.marketplace = sha('d'); }, 'RELEASE_SET_MISMATCH'],
  'R6 not zero': [(r) => { r.conditions.P2.counts.R6 = 1; }, 'R_NOT_ZERO'],
  'R unmeasured': [(r) => { delete r.conditions.P2.counts.R3; }, 'R_NOT_ZERO'],
  'inflight entries': [(r) => { r.conditions.P2.inflightEntries = 2; }, 'INFLIGHT_ENTRIES'],
  'suppression not ruled out': [(r) => { delete r.conditions.P2.suppressionOrScannerWeakening; }, 'SUPPRESSION_NOT_RULED_OUT'],
  'no scanner version': [(r) => { delete r.conditions.P2.scannerVersion; }, 'NO_SCANNER_VERSION'],
  'digest missing (build id only)': [(r) => { r.conditions.P4.digests = { marketplace: 'build-795e5b6c', provider: dg('2') }; }, 'DIGEST_MISSING'],
  'digests equal': [(r) => { r.conditions.P4.digests.provider = dg('1'); }, 'DIGEST_NOT_DISTINCT'],
  'runtime id missing': [(r) => { delete r.conditions.P4.runtimeIds.provider; }, 'RUNTIME_ID_MISSING'],
  'rollback drill not passed': [(r) => { r.conditions.P4.drills.independentRollback = 'PARTIAL'; }, 'DRILL_NOT_PASSED'],
  'P5 no approver': [(r) => { delete r.p5.approver; }, 'P5_FIELD_MISSING'],
  'P5 no revisions': [(r) => { r.p5.branchRevisions = {}; }, 'P5_FIELD_MISSING'],
  'P5 no evidence links': [(r) => { r.p5.evidenceLinks = []; }, 'P5_FIELD_MISSING'],
};
for (const [name, [mutate, code]] of Object.entries(MUTATIONS)) {
  test(`mutation rejects: ${name}`, () => {
    const r = good(); mutate(r);
    const out = evaluateV21Entry(r, cur(), NOW);
    assert.equal(out.verdict, 'NOT_MET');
    assert.ok(codes(out).includes(code), `${code} in ${codes(out)}`);
  });
}
test('validator output states it sets nothing', () => assert.match(evaluateV21Entry(good(), cur(), NOW).note, /sets no gate/));
