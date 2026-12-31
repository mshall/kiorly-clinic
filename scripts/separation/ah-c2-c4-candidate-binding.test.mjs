#!/usr/bin/env node
// Q-428 (AH-C2 criterion 4): candidate head registration and review binding. FIXTURE_TESTED only.
// Hermetic: every manifest, evidence record, mailbox ANSWER and SHA is built in this file. Nothing here reads the real
// `_docs/separation/ah-c2-manifest.json`, so the real manifest's transient state (null heads, blocker text, evidence
// hash) can never turn these tests red or green. Every SHA below is synthetic.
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

const HERE = dirname(fileURLToPath(import.meta.url));
const VERIFY = join(HERE, 'ah-c2-verify.mjs');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const hex40 = (seed) => createHash('sha1').update(`q428-fixture-${seed}`).digest('hex');

const NOW = '2026-12-28T12:00:00Z';
const FROZEN = { clinic: hex40('clinic-frozen'), marketplace: hex40('mp-frozen'), 'provider-services': hex40('ps-frozen'), 'backend-components': hex40('bc-frozen') };
const MOVED_CLINIC = hex40('clinic-moved');
const C4_FILE = 'evidence/c4-non-owned-accounted.json';
const KIMI = { agent: 'kimi', session: 'kimi-q428-fixture-session' };

const genericRow = (id) => ({
  id, title: `criterion ${id}`, risk: 1, planState: 'NO_EVIDENCE', knownGap: null, evidenceSource: 'fixture',
  threshold: { text: 'fixture', checks: [{ metric: 'x', op: '==', value: 0 }] },
  requiredEvidenceKinds: ['MEASURED'], allowedEnvironments: ['LOCAL'], applicableRepos: ['clinic'],
  authors: [{ agent: 'claude', session: null }], rowAuthor: 'claude-fixture', docEditors: [],
  verifierRequirement: { minVerifiers: 1, minForeignFamily: 0 }, reducedIndependence: false,
  evidence: [], verifiers: [], blocker: null, founderGate: false,
});

// Mirrors the shape of manifest row 4 (risk 2, clinic only, deepseek author, one foreign-family verifier, 152/149/3 checks).
const row4 = () => ({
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
});

function c4Evidence(clinicSha, over = {}) {
  return {
    criterion: 4, kind: 'MEASURED', environment: 'LOCAL', mockOnly: false, skipped: 0,
    command: 'node scripts/separation/ah-c2-c4-independent.mjs --schema <fixture> --owners <fixture> --claimed <fixture>',
    expected: 'non-owned 152, unmapped 0', actual: 'non-owned 152, unmapped 0',
    measured: { unowned_models: 0, transitional_without_expiry: 0, transitional_count: 149, contract_count: 3, non_owned_total: 152 },
    shaSet: { clinic: clinicSha }, executedAtUtc: '2026-12-28T10:00:00Z', validUntilUtc: '2026-12-31T10:00:00Z', ...over,
  };
}

/** Today's state: heads null, row 4 blocker recorded, evidence present, no verifier, no review. */
function todayState() {
  const rows = Array.from({ length: 15 }, (_, i) => (i + 1 === 4 ? row4() : i + 1 === 2 ? { ...genericRow(2), knownGap: N7_ROW2_KNOWN_GAP } : genericRow(i + 1)));
  const manifest = {
    schemaVersion: 1, tool: 'ah-c2-verify', description: 'Q-428 hermetic fixture',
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
  const files = {};
  setEvidence({ manifest, files }, c4Evidence(hex40('clinic-old-record')));
  return { manifest, files, reviews: [], remoteHeads: null, now: NOW };
}

function setEvidence(s, body) {
  s.files[C4_FILE] = JSON.stringify(body, null, 2);
  s.manifest.rows.find((r) => r.id === 4).evidence = [{ file: C4_FILE, sha256: sha256(s.files[C4_FILE]) }];
}

/** The registration sweep proposed by Q-428, applied to a fixture: heads, row 4 verifier, blocker cleared, fresh evidence. */
function sweep(s, heads = FROZEN, verifierId = KIMI) {
  for (const [repo, sha] of Object.entries(heads)) s.manifest.candidate.repos[repo].sha = sha;
  const r = s.manifest.rows.find((x) => x.id === 4);
  r.verifiers = [verifierId];
  r.blocker = null;
  setEvidence(s, c4Evidence(heads.clinic));
  s.remoteHeads = { ...heads };
  return s;
}

/** A mailbox ANSWER as the reviewer files it, turned into `--reviews` records by the Q-248 producer. */
function answer({ name = '20261228T1100Z-kimi-to-cursor-ANSWER-review-c4.md', from = KIMI.agent, session = KIMI.session, head = FROZEN.clinic, verdict = 'APPROVE', criterion = '4', repo = 'clinic' } = {}) {
  return { file: name, text: `---\nfrom: ${from}\ntype: ANSWER\ncriterion: ${criterion}\nreview-repo: ${repo}\nreview-verdict: ${verdict}\nbound-head: ${head}\nreview-session: ${session}\n---\n\nbody\n` };
}
const recordsFrom = (files, source = 'origin/main') => buildRecords(files, { source }).records;

const evalC4 = (s) => verifier.evaluate(s.manifest, {
  now: s.now, reviews: s.reviews, remoteHeads: s.remoteHeads,
  readEvidence: (f) => (f in s.files ? s.files[f] : null), manifestSha256: '0'.repeat(64),
}).rows.find((r) => r.id === 4);
const codes = (row) => row.reasons.map((r) => r.code);

test('fixture manifest is valid and hermetic (built here, not read from the repo)', () => {
  const s = todayState();
  assert.deepEqual(verifier.validateManifest(s.manifest), []);
  assert.deepEqual(verifier.validateManifest(sweep(todayState()).manifest), []);
});

test('heads null as today: C4 BLOCKED, CANDIDATE_HEAD_UNSET recorded, never MET', () => {
  const s = todayState();
  const r = evalC4(s);
  assert.equal(r.state, 'BLOCKED');
  assert.ok(codes(r).includes('BLOCKER_RECORDED'));
  assert.ok(codes(r).includes('CANDIDATE_HEAD_UNSET'));
  assert.ok(codes(r).includes('NO_VERIFIER'));
});

test('heads null but blocker cleared: still not MET (CANDIDATE_HEAD_UNSET is STALE) and a review cannot bind to a null head', () => {
  const s = sweep(todayState());
  for (const repo of Object.keys(s.manifest.candidate.repos)) s.manifest.candidate.repos[repo].sha = null;
  s.reviews = recordsFrom([answer()]);
  const r = evalC4(s);
  assert.equal(r.state, 'STALE');
  assert.ok(codes(r).includes('CANDIDATE_HEAD_UNSET'));
  assert.ok(codes(r).includes('OLD_REVIEW_HEAD'));
});

test('heads set and a matching kimi APPROVE within 72 h: review binding satisfied, row 4 computes MET (fixture only)', () => {
  const s = sweep(todayState());
  s.reviews = recordsFrom([answer()]);
  assert.equal(s.reviews.length, 1);
  assert.equal(s.reviews[0].criterion, 4);
  const r = evalC4(s);
  assert.equal(r.state, 'MET', JSON.stringify(r.reasons));
  assert.ok(codes(r).includes('CURRENT_MET'));
});

test('review-head differs from the frozen head: OLD_REVIEW_HEAD, not MET', () => {
  const s = sweep(todayState());
  s.reviews = recordsFrom([answer({ head: MOVED_CLINIC })]);
  const r = evalC4(s);
  assert.equal(r.state, 'STALE');
  assert.ok(codes(r).includes('OLD_REVIEW_HEAD'));
});

test('latest review per reviewer decides: a later record at another head unbinds an earlier match', () => {
  const s = sweep(todayState());
  s.reviews = recordsFrom([answer(), answer({ name: '20261228T1130Z-kimi-to-cursor-ANSWER-review-c4-again.md', head: MOVED_CLINIC })]);
  const r = evalC4(s);
  assert.notEqual(r.state, 'MET');
  assert.ok(codes(r).includes('OLD_REVIEW_HEAD'));
});

test('evidence record older than maxEvidenceAgeHours (72 h): EXPIRED, not MET', () => {
  const s = sweep(todayState());
  s.reviews = recordsFrom([answer()]);
  s.now = '2026-12-31T10:00:01Z'; // 72 h and 1 s after executedAtUtc, also past validUntilUtc
  const r = evalC4(s);
  assert.equal(r.state, 'STALE');
  assert.ok(codes(r).includes('EXPIRED'));
  const s2 = sweep(todayState());
  s2.reviews = recordsFrom([answer()]);
  setEvidence(s2, c4Evidence(FROZEN.clinic, { executedAtUtc: '2026-12-25T11:59:00Z', validUntilUtc: '2027-01-30T00:00:00Z' }));
  assert.ok(codes(evalC4(s2)).includes('EXPIRED'), 'age > 72 h expires even when validUntilUtc is later');
});

test('PINNING (current behaviour): the verifier does not age a review record; only the evidence record expires', () => {
  const s = sweep(todayState());
  s.reviews = recordsFrom([answer({ name: '20261224T0900Z-kimi-to-cursor-ANSWER-review-c4.md' })]); // 99 h before NOW
  const r = evalC4(s);
  assert.equal(r.state, 'MET', 'a review bound to the exact frozen head is not aged by ah-c2-verify; see the Q-428 design doc section 5');
});

test('moved candidate head (re-registered) unbinds the old evidence and review; a full re-sweep binds again', () => {
  const s = sweep(todayState());
  s.reviews = recordsFrom([answer()]);
  assert.equal(evalC4(s).state, 'MET');
  s.manifest.candidate.repos.clinic.sha = MOVED_CLINIC;
  s.remoteHeads.clinic = MOVED_CLINIC;
  const moved = evalC4(s);
  assert.equal(moved.state, 'STALE');
  assert.ok(codes(moved).includes('STALE_HEAD'));
  assert.ok(codes(moved).includes('OLD_REVIEW_HEAD'));
  const re = sweep(s, { ...FROZEN, clinic: MOVED_CLINIC });
  re.reviews = recordsFrom([answer({ head: MOVED_CLINIC })]);
  assert.equal(evalC4(re).state, 'MET');
});

test('remote main moves after registration: MOVED_REMOTE; no remote heads supplied: REMOTE_HEAD_UNCHECKED', () => {
  const s = sweep(todayState());
  s.reviews = recordsFrom([answer()]);
  s.remoteHeads.clinic = MOVED_CLINIC;
  assert.ok(codes(evalC4(s)).includes('MOVED_REMOTE'));
  s.remoteHeads = null;
  const r = evalC4(s);
  assert.equal(r.state, 'STALE');
  assert.ok(codes(r).includes('REMOTE_HEAD_UNCHECKED'));
});

test('review-repo must be the manifest key `clinic`; `C4` normalises to criterion 4', () => {
  const s = sweep(todayState());
  s.reviews = recordsFrom([answer({ repo: 'mshall/kiorly-clinic' })]);
  const r = evalC4(s);
  assert.equal(r.state, 'BLOCKED');
  assert.ok(codes(r).includes('NO_REVIEW_RECORD'));
  s.reviews = recordsFrom([answer({ criterion: 'C4' })]);
  assert.equal(evalC4(s).state, 'MET');
});

test('independence: an author-family verifier or an untrusted source never binds', () => {
  const ds = { agent: 'deepseek', session: 'deepseek-q428-fixture-session' };
  const s = sweep(todayState(), FROZEN, ds);
  s.reviews = recordsFrom([answer({ from: ds.agent, session: ds.session })]);
  const r = evalC4(s);
  assert.equal(r.state, 'NOT_MET');
  assert.ok(codes(r).includes('SELF_APPROVAL'));
  const u = sweep(todayState());
  u.reviews = recordsFrom([answer()], 'local-dir');
  assert.ok(codes(evalC4(u)).includes('UNTRUSTED_REVIEW_SOURCE'));
  const v = sweep(todayState());
  v.reviews = recordsFrom([answer({ session: 'another-session' })]);
  assert.ok(codes(evalC4(v)).includes('NO_REVIEW_RECORD'), 'record session must equal the manifest verifier session');
});

test('the proposed manifest change uses existing keys only: an added row key or a short SHA is INVALID_MANIFEST', () => {
  const s = sweep(todayState());
  s.manifest.rows.find((r) => r.id === 4).reviewHead = FROZEN.clinic;
  assert.ok(verifier.validateManifest(s.manifest).some((e) => e.includes('unknown key "reviewHead"')));
  const t = sweep(todayState());
  t.manifest.candidate.repos.clinic.sha = FROZEN.clinic.slice(0, 8);
  assert.ok(verifier.validateManifest(t.manifest).some((e) => e.includes('candidate.repos.clinic.sha')));
});

test('CLI: --reviews and --remote-heads bind C04 exactly as the coordinator sweep runs it', () => {
  const d = mkdtempSync(join(tmpdir(), 'q428-'));
  try {
    const s = sweep(todayState());
    mkdirSync(join(d, 'evidence'));
    writeFileSync(join(d, C4_FILE), s.files[C4_FILE]);
    writeFileSync(join(d, 'manifest.json'), JSON.stringify(s.manifest, null, 2));
    writeFileSync(join(d, 'heads.json'), JSON.stringify(s.remoteHeads));
    const run = (reviews) => {
      writeFileSync(join(d, 'reviews.json'), JSON.stringify({ records: reviews }));
      return spawnSync(process.execPath, [VERIFY, '--manifest', join(d, 'manifest.json'), '--reviews', join(d, 'reviews.json'), '--remote-heads', join(d, 'heads.json'), '--now', NOW], { encoding: 'utf8' });
    };
    const ok = run(recordsFrom([answer()]));
    assert.equal(ok.status, 1, 'NO_GO overall: the other 14 fixture rows have no evidence');
    assert.match(ok.stdout, /C04 {2}MET\s+CURRENT_MET/);
    const old = run(recordsFrom([answer({ head: MOVED_CLINIC })]));
    assert.match(old.stdout, /C04 {2}STALE\s+OLD_REVIEW_HEAD/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
