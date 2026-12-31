#!/usr/bin/env node
// Q-428 (AH-C2 criterion 4): C4 registration sweep under the MERGED Q-476 rule R1, and review binding. FIXTURE_TESTED only.
//
// Hermetic: every manifest, evidence record, review ANSWER, chain and SHA is built in this file. Nothing reads the real
// `_docs/separation/ah-c2-manifest.json`. Every SHA below is synthetic.
//
// Why this file exists. Merged Q-476 (R1, `scripts/separation/ah-c2-registration-chain.mjs`) accepts a later Clinic head T
// as the frozen candidate H0 only when the manifest at T and at H0, with ONLY `candidate.repos.*.sha` and `rows[*].evidence`
// removed, hash equal (skeletonSha256). The first Q-428 design (cursor PR 934, base before Q-476 merged) put row-4
// `verifiers`, `blocker` and `knownGap` into the registration commit. Test 1 shows that shape is refused by the merged
// code: the skeleton differs and C04 stays MOVED_REMOTE. The corrected procedure lands those three fields BEFORE H0 and
// keeps the registration commit to the two excluded fields; tests 2 to 7 pin that shape end to end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as verifier from './ah-c2-verify.mjs';
import { n7Entry, N7_ROW2_KNOWN_GAP } from './ah-c2-verify.fixtures.mjs';
import { buildRecords } from './ah-c2-reviews-from-mailbox.mjs';
import { skeletonSha256, clinicDescendantAccepted, chainOk, CHAIN_VERSION } from './ah-c2-registration-chain.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const VERIFY = join(HERE, 'ah-c2-verify.mjs');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const hex40 = (seed) => createHash('sha1').update(`q428-r1-fixture-${seed}`).digest('hex');

const NOW = '2026-12-29T09:00:00Z';
const H0 = hex40('clinic-H0');
const T = hex40('clinic-T-registration');
const HEADS_AT_H0 = { clinic: H0, marketplace: hex40('mp'), 'provider-services': hex40('ps'), 'backend-components': hex40('bc') };
const OLD_EVIDENCE = 'evidence/c4-non-owned-accounted.json';
const NEW_EVIDENCE = 'evidence/c4-non-owned-accounted-20261229.json';
const ANSWER_FILE = '20261229T0830Z-kimi-to-claude-coordinator-ANSWER-c4-verifier-aaaaaaaa.md';
const KIMI = { agent: 'kimi', session: 'kimi-c4-verifier-q428-r1-fixture' };

const genericRow = (id) => ({
  id, title: `criterion ${id}`, risk: 1, planState: 'NO_EVIDENCE', knownGap: null, evidenceSource: 'fixture',
  threshold: { text: 'fixture', checks: [{ metric: 'x', op: '==', value: 0 }] },
  requiredEvidenceKinds: ['MEASURED'], allowedEnvironments: ['LOCAL'], applicableRepos: ['clinic'],
  authors: [{ agent: 'claude', session: null }], rowAuthor: 'claude-fixture', docEditors: [],
  verifierRequirement: { minVerifiers: 1, minForeignFamily: 0 }, reducedIndependence: false,
  evidence: [], verifiers: [], blocker: null, founderGate: false,
});

// Mirrors manifest row 4 at 2026-12-28 (risk 2, clinic only, deepseek author, one foreign-family verifier, 152/149/3 checks).
const row4 = (over = {}) => ({
  ...genericRow(4), title: 'Non-owned models accounted', risk: 2, planState: 'PARTIAL',
  knownGap: 'candidate heads not fixed; no verifier bound to a review record',
  evidenceSource: 'local script: independent verifier script that does not reuse the derive script',
  threshold: { text: '0 unowned; 0 without expiry; 152 non-owned accounted', checks: [
    { metric: 'unowned_models', op: '==', value: 0 }, { metric: 'transitional_without_expiry', op: '==', value: 0 },
    { metric: 'transitional_count', op: '==', value: 149 }, { metric: 'contract_count', op: '==', value: 3 },
    { metric: 'non_owned_total', op: '==', value: 152 },
  ] },
  allowedEnvironments: ['LOCAL', 'CI'], authors: [{ agent: 'deepseek', session: null }], rowAuthor: 'claude-w644',
  verifierRequirement: { minVerifiers: 1, minForeignFamily: 1 },
  blocker: 'candidate head fixing and a verifier review record bound to the candidate head',
  ...over,
});

function manifestWith(row4Over = {}) {
  const rows = Array.from({ length: 15 }, (_, i) => (i + 1 === 4 ? row4(row4Over) : i + 1 === 2 ? { ...genericRow(2), knownGap: N7_ROW2_KNOWN_GAP } : genericRow(i + 1)));
  return {
    schemaVersion: 1, tool: 'ah-c2-verify', description: 'Q-428 R1 hermetic fixture',
    policy: {
      maxEvidenceAgeHours: 72, trustedReviewSource: 'origin/main',
      families: [
        { family: 'claude', prefixes: ['claude'], reviewerEligible: true },
        { family: 'deepseek', prefixes: ['deepseek'], reviewerEligible: true },
        { family: 'kimi', prefixes: ['kimi'], reviewerEligible: true },
        { family: 'local', prefixes: ['qwen', 'local'], reviewerEligible: false },
      ],
    },
    candidate: { note: 'fixture', repos: { clinic: { sha: null }, marketplace: { sha: null }, 'provider-services': { sha: null }, 'backend-components': { sha: null } } },
    rows, c15Prerequisites: [n7Entry()],
  };
}

function c4Evidence(clinicSha, over = {}) {
  return {
    criterion: 4, kind: 'MEASURED', environment: 'LOCAL', mockOnly: false, skipped: 0,
    command: 'node scripts/separation/ah-c2-c4-independent.mjs --schema <fixture> --owners <fixture> --claimed <fixture>',
    expected: 'non-owned 152, unmapped 0', actual: 'non-owned 152, unmapped 0',
    measured: { unowned_models: 0, transitional_without_expiry: 0, transitional_count: 149, contract_count: 3, non_owned_total: 152 },
    shaSet: { clinic: clinicSha }, executedAtUtc: '2026-12-29T08:00:00Z', validUntilUtc: '2026-12-30T08:00:00Z', ...over,
  };
}
const evidenceText = (body) => JSON.stringify(body, null, 2);
const oldEvidence = c4Evidence(hex40('clinic-old-record'), { executedAtUtc: '2026-12-27T15:31:37Z', validUntilUtc: '2026-12-30T15:31:37Z' });
const newEvidence = c4Evidence(H0);

/** Sets rows[4].evidence to exactly one ref (what the registration commit must carry). */
function setEvidence(m, file, body) {
  m.rows.find((r) => r.id === 4).evidence = [{ file, sha256: sha256(evidenceText(body)) }];
}

/** Today's shape on main: heads null, row-4 blocker recorded, old evidence, no verifier. */
function todayManifest() {
  const m = manifestWith();
  setEvidence(m, OLD_EVIDENCE, oldEvidence);
  return m;
}

/** The PRE-H0 commit: kimi verifier identity + session pre-registered, blocker cleared, knownGap final. Heads still null. */
function preH0Manifest() {
  const m = manifestWith({
    verifiers: [KIMI],
    blocker: null,
    knownGap: 'candidate heads frozen at H0; kimi pre-registered as C4 verifier; evidence regenerated at H0',
  });
  setEvidence(m, OLD_EVIDENCE, oldEvidence);
  return m;
}

/** The registration commit, planned on top of H0: ONLY candidate.repos.*.sha and rows[4].evidence change. */
function registeredManifest() {
  const m = preH0Manifest();
  for (const [repo, sha] of Object.entries(HEADS_AT_H0)) m.candidate.repos[repo].sha = sha;
  setEvidence(m, NEW_EVIDENCE, newEvidence);
  return m;
}

/** The three paths a registration-only H0..T diff has: manifest M, new referenced evidence A, kimi ANSWER A (mailbox). */
const REGISTRATION_ENTRIES = [
  ['M', '_docs/separation/ah-c2-manifest.json'],
  ['A', `_docs/separation/${NEW_EVIDENCE}`],
  ['A', `_docs/agent-mailbox/${ANSWER_FILE}`],
];

/** What buildChain() emits for H0..T, modelled hermetically. `added` lists repo-relative paths the head manifest references. */
function chainFor(mAtH0, mAtT, entries = REGISTRATION_ENTRIES, added = [NEW_EVIDENCE]) {
  const changedEntries = entries.map(([status, path]) => ({ status, path }));
  return {
    version: CHAIN_VERSION, repo: 'clinic', h0: H0, head: T, ancestor: true,
    changedPaths: changedEntries.map((e) => e.path),
    changedEntries,
    inputSet: {
      evidenceFiles: [`_docs/separation/${OLD_EVIDENCE}`], namedInputs: [],
      addedEvidenceFiles: added.map((p) => `_docs/separation/${p}`),
    },
    skeletonSha256: { h0: skeletonSha256(mAtH0), head: skeletonSha256(mAtT) },
  };
}

function answer({ name = ANSWER_FILE, from = KIMI.agent, session = KIMI.session, head = H0, verdict = 'APPROVE', criterion = '4', repo = 'clinic' } = {}) {
  return { file: `_docs/agent-mailbox/${name}`, text: `---\nfrom: ${from}\ntype: ANSWER\ncriterion: ${criterion}\nreview-repo: ${repo}\nreview-verdict: ${verdict}\nbound-head: ${head}\nreview-session: ${session}\n---\n\nbody\n` };
}
const recordsFrom = (files, source = 'origin/main') => buildRecords(files, { source }).records;

/** State at T: manifests, evidence files, the kimi ANSWER bound to H0, remote heads with clinic = T, and the R1 chain. */
function sweepState() {
  const m0 = preH0Manifest(); const mT = registeredManifest();
  return {
    m0, mT, chain: chainFor(m0, mT),
    files: { [OLD_EVIDENCE]: evidenceText(oldEvidence), [NEW_EVIDENCE]: evidenceText(newEvidence) },
    reviews: recordsFrom([answer()]),
    remoteHeads: { ...HEADS_AT_H0, clinic: T },
  };
}

const evalC4 = (m, s, { registrationChain = null } = {}) => verifier.evaluate(m, {
  now: NOW, reviews: s.reviews, remoteHeads: s.remoteHeads, registrationChain,
  readEvidence: (f) => (f in s.files ? s.files[f] : null), manifestSha256: '0'.repeat(64),
}).rows.find((r) => r.id === 4);
const codes = (row) => row.reasons.map((r) => r.code);

/** Paths whose JSON value differs. Descends objects and the `rows` array only; every other array (rows[3].evidence,
 *  threshold.checks, ...) is compared whole, so `rows.3.evidence` reads as the one excluded field R1 names. */
function changedLeafPaths(a, b, prefix = '') {
  const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (prefix === 'rows' && Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    return a.flatMap((v, i) => changedLeafPaths(v, b[i], `rows.${i}`));
  }
  if (isObj(a) && isObj(b)) {
    const out = [];
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (!(k in a) || !(k in b)) { out.push(p); continue; }
      out.push(...changedLeafPaths(a[k], b[k], p));
    }
    return out;
  }
  return JSON.stringify(a) === JSON.stringify(b) ? [] : [prefix];
}

test('R1 (red under the old design): changing row-4 verifiers, blocker and knownGap in the registration commit is refused', () => {
  // Exactly the shape the first Q-428 design (PR 934 section 3) proposed: one post-H0 commit changes heads, evidence AND row 4.
  const m0 = todayManifest();
  const mT = JSON.parse(JSON.stringify(m0));
  for (const [repo, sha] of Object.entries(HEADS_AT_H0)) mT.candidate.repos[repo].sha = sha;
  const r = mT.rows.find((x) => x.id === 4);
  r.verifiers = [KIMI]; r.blocker = null; r.knownGap = 'candidate heads frozen; verifier bound to a review record';
  setEvidence(mT, NEW_EVIDENCE, newEvidence);
  assert.notEqual(skeletonSha256(m0), skeletonSha256(mT), 'the three non-excluded row-4 fields change the skeleton hash');
  const chain = chainFor(m0, mT);
  const direct = clinicDescendantAccepted({ chain, candidateSha: H0, remoteHead: T, manifest: mT });
  assert.equal(direct.ok, false);
  assert.match(direct.message, /skeleton/i);
  const s = { ...sweepState(), mT, files: { [OLD_EVIDENCE]: evidenceText(oldEvidence), [NEW_EVIDENCE]: evidenceText(newEvidence) }, chain };
  const row = evalC4(mT, s, { registrationChain: chain });
  assert.equal(row.state, 'STALE');
  assert.ok(codes(row).includes('MOVED_REMOTE'));
  assert.ok(row.reasons.some((x) => x.code === 'MOVED_REMOTE' && /registration chain refused/.test(x.message) && /skeleton/i.test(x.message)));
});

test('R1: row-4 edits BEFORE H0 plus a registration commit that touches only candidate SHAs and rows[4].evidence keeps the skeleton equal and is accepted', () => {
  const m0 = preH0Manifest(); const mT = registeredManifest();
  assert.deepEqual(verifier.validateManifest(m0), []);
  assert.deepEqual(verifier.validateManifest(mT), []);
  assert.equal(skeletonSha256(m0), skeletonSha256(mT));
  assert.deepEqual(changedLeafPaths(m0, mT).sort(), [
    'candidate.repos.backend-components.sha', 'candidate.repos.clinic.sha', 'candidate.repos.marketplace.sha',
    'candidate.repos.provider-services.sha', 'rows.3.evidence',
  ]);
  const chain = chainFor(m0, mT);
  assert.deepEqual(chainOk(chain), { ok: true, message: 'registration-only descendant' });
  assert.equal(clinicDescendantAccepted({ chain, candidateSha: H0, remoteHead: T, manifest: mT }).ok, true);
  // The pre-H0 manifest is a normal reviewed manifest edit, not a registration field: it moves H0 only if merged before H0 is chosen.
  const late = preH0Manifest();
  assert.notEqual(skeletonSha256(todayManifest()), skeletonSha256(late), 'verifiers/blocker/knownGap pre-registration is itself a skeleton change (must be pre-H0)');
});

test('C4 binds at T only with the R1 chain: kimi APPROVE bound to the frozen head H0, pre-registered session, new evidence file', () => {
  const s = sweepState();
  const met = evalC4(s.mT, s, { registrationChain: s.chain });
  assert.equal(met.state, 'MET', JSON.stringify(met.reasons));
  assert.ok(codes(met).includes('CURRENT_MET'));
  // Same inputs, no --registration-chain: remote clinic head T != candidate H0 -> STALE MOVED_REMOTE.
  const noChain = evalC4(s.mT, s);
  assert.equal(noChain.state, 'STALE');
  assert.ok(codes(noChain).includes('MOVED_REMOTE'));
  // Review bound to T instead of the frozen head H0: OLD_REVIEW_HEAD.
  const toT = evalC4(s.mT, { ...s, reviews: recordsFrom([answer({ head: T })]) }, { registrationChain: s.chain });
  assert.equal(toT.state, 'STALE');
  assert.ok(codes(toT).includes('OLD_REVIEW_HEAD'));
  // Review filed under a session other than the pre-registered one: NO_REVIEW_RECORD.
  const otherSession = evalC4(s.mT, { ...s, reviews: recordsFrom([answer({ session: 'kimi-some-other-session' })]) }, { registrationChain: s.chain });
  assert.equal(otherSession.state, 'BLOCKED');
  assert.ok(codes(otherSession).includes('NO_REVIEW_RECORD'));
  // A later APPROVE from the pre-registered session at another head is the latest record and unbinds the H0 match.
  const later = evalC4(s.mT, { ...s, reviews: recordsFrom([answer({ name: '20261229T0901Z-kimi-to-claude-coordinator-ANSWER-c4-again.md', head: T })]) }, { registrationChain: s.chain });
  assert.equal(later.state, 'STALE');
  assert.ok(codes(later).includes('OLD_REVIEW_HEAD'));
});

test('R1 evidence rules: the H0-referenced evidence file never changes; a NEW referenced file is allowed; the old row-4 ref must be replaced, not kept', () => {
  const m0 = preH0Manifest(); const mT = registeredManifest();
  // (a) modifying the H0-referenced evidence file in place is a verifier-input change.
  const inPlace = chainOk(chainFor(m0, mT, [['M', '_docs/separation/ah-c2-manifest.json'], ['M', `_docs/separation/${OLD_EVIDENCE}`], ['A', `_docs/agent-mailbox/${ANSWER_FILE}`]], []));
  assert.equal(inPlace.ok, false);
  assert.equal(inPlace.reasonCode, 'R1_INPUT_PATH_CHANGED');
  // (b) a new file under _docs/separation/ is allowed ONLY as evidence the head manifest references.
  const unreferenced = chainOk(chainFor(m0, mT, [['M', '_docs/separation/ah-c2-manifest.json'], ['A', `_docs/separation/${NEW_EVIDENCE}`], ['A', `_docs/agent-mailbox/${ANSWER_FILE}`]], []));
  assert.equal(unreferenced.ok, false);
  assert.equal(unreferenced.reasonCode, 'R1_INPUT_PATH_CHANGED');
  assert.equal(chainOk(chainFor(m0, mT)).ok, true);
  // (c) evidence arrays are rounded: if the registration commit KEPT the old H0 ref beside the new one (what an append does),
  // the verifier evaluates the old record too. Its shaSet.clinic is the old head, not H0 -> STALE_HEAD, never MET.
  const s = sweepState();
  const kept = JSON.parse(JSON.stringify(s.mT));
  kept.rows.find((r) => r.id === 4).evidence.unshift({ file: OLD_EVIDENCE, sha256: sha256(evidenceText(oldEvidence)) });
  const row = evalC4(kept, s, { registrationChain: s.chain });
  assert.equal(row.state, 'STALE');
  assert.ok(codes(row).includes('STALE_HEAD'));
});

test('CLI: --registration-chain binds C04 at T; without it the same inputs print MOVED_REMOTE', () => {
  const d = mkdtempSync(join(tmpdir(), 'q428-r1-'));
  try {
    const s = sweepState();
    mkdirSync(join(d, 'evidence'));
    writeFileSync(join(d, NEW_EVIDENCE), s.files[NEW_EVIDENCE]);
    writeFileSync(join(d, 'manifest.json'), JSON.stringify(s.mT, null, 2));
    writeFileSync(join(d, 'heads.json'), JSON.stringify(s.remoteHeads));
    writeFileSync(join(d, 'reviews.json'), JSON.stringify({ records: s.reviews }));
    writeFileSync(join(d, 'chain.json'), JSON.stringify(s.chain));
    const run = (extra = []) => spawnSync(process.execPath, [VERIFY, '--manifest', join(d, 'manifest.json'), '--reviews', join(d, 'reviews.json'), '--remote-heads', join(d, 'heads.json'), '--now', NOW, ...extra], { encoding: 'utf8' });
    const ok = run(['--registration-chain', join(d, 'chain.json')]);
    assert.equal(ok.status, 1, 'NO_GO overall: the other 14 fixture rows have no evidence');
    assert.match(ok.stdout, /C04 {2}MET\s+CURRENT_MET/);
    const without = run([]);
    assert.match(without.stdout, /C04 {2}STALE\s+MOVED_REMOTE/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('pre-H0 pre-registration is never a MET claim: null heads are STALE CANDIDATE_HEAD_UNSET; listed verifier with no record is BLOCKED NO_REVIEW_RECORD', () => {
  const s = sweepState();
  const atH0 = evalC4(s.m0, s);
  assert.equal(atH0.state, 'STALE');
  assert.ok(codes(atH0).includes('CANDIDATE_HEAD_UNSET'));
  assert.ok(codes(atH0).includes('OLD_REVIEW_HEAD'));
  const noReview = evalC4(s.mT, { ...s, reviews: [] }, { registrationChain: s.chain });
  assert.equal(noReview.state, 'BLOCKED');
  assert.ok(codes(noReview).includes('NO_REVIEW_RECORD'));
});

test('R1: any other post-H0 file under _docs/separation/ is refused; modifying an existing mailbox record is refused', () => {
  const m0 = preH0Manifest(); const mT = registeredManifest();
  const strayDoc = chainOk(chainFor(m0, mT, [
    ['M', '_docs/separation/ah-c2-manifest.json'], ['A', `_docs/separation/${NEW_EVIDENCE}`], ['A', `_docs/agent-mailbox/${ANSWER_FILE}`],
    ['A', '_docs/separation/Q428_C4_CANDIDATE_HEAD_REGISTRATION_DESIGN_2026-12-28.md'],
  ], [NEW_EVIDENCE]));
  assert.equal(strayDoc.ok, false);
  assert.equal(strayDoc.reasonCode, 'R1_INPUT_PATH_CHANGED');
  assert.match(strayDoc.message, /Q428_C4_CANDIDATE_HEAD_REGISTRATION_DESIGN_2026-12-28\.md/);
  const mailboxEdit = chainOk(chainFor(m0, mT, [
    ['M', '_docs/separation/ah-c2-manifest.json'], ['A', `_docs/separation/${NEW_EVIDENCE}`], ['A', `_docs/agent-mailbox/${ANSWER_FILE}`],
    ['M', '_docs/agent-mailbox/20261228T1315Z-cursor-to-kimi-deepseek-claude-independent-reviewer-REQUEST-review-clinic-934-q428.md'],
  ], [NEW_EVIDENCE]));
  assert.equal(mailboxEdit.ok, false);
  assert.equal(mailboxEdit.reasonCode, 'R1_MAILBOX_RECORD_MUTATED');
});
