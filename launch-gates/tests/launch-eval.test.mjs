import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { evaluate, VERDICT_ELIGIBLE, VERDICT_NO_GO, VERDICT_INVALID } from '../launch-eval.mjs';
import { goodManifest, gate, NOW } from './fixtures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ev = (m, o = {}) => evaluate(m, { now: NOW, ...o });
const eff = (r, id) => r.gates.find((g) => g.id === id).effective;
const noGo = (m, id, status, o) => { const r = ev(m, o); assert.equal(r.verdict, VERDICT_NO_GO); assert.equal(r.exitCode, 1); assert.equal(eff(r, id), status, JSON.stringify(r.gates.find((g) => g.id === id))); return r; };

test('control: an all-current-PASS synthetic candidate is ELIGIBLE_FOR_FOUNDER_REVIEW and never promotes', () => {
  const r = ev(goodManifest());
  assert.equal(r.verdict, VERDICT_ELIGIBLE); assert.equal(r.exitCode, 0); assert.equal(r.promotes, false); assert.equal(r.summary.PASS, 20);
});

test('NEGATIVE missing gate: removing any gate refuses the candidate', () => {
  for (const id of ['G01', 'G10', 'G20']) {
    const m = goodManifest(); m.gates = m.gates.filter((g) => g.id !== id);
    noGo(m, id, 'NOT_RUN');
  }
});
test('NEGATIVE failed gate: one FAIL refuses the candidate', () => {
  const m = goodManifest(); gate(m, 'G09').status = 'FAIL'; gate(m, 'G09').blocker = 'last-slot race produced two reservations';
  noGo(m, 'G09', 'FAIL');
});
test('NEGATIVE declared PASS whose actual result differs from expected is a FAIL', () => {
  const m = goodManifest(); gate(m, 'G05').actual = 'exit 1, 3 failed'; const r = noGo(m, 'G05', 'FAIL'); assert.equal(r.summary.declaredMismatches, 1);
});
test('NEGATIVE blocked / not-run / stale declared statuses all refuse', () => {
  for (const s of ['BLOCKED', 'NOT_RUN', 'STALE']) { const m = goodManifest(); gate(m, 'G12').status = s; noGo(m, 'G12', s); }
});
test('NEGATIVE stale digest: evidence SHA differs from the candidate SHA', () => {
  const m = goodManifest(); gate(m, 'G02').evidence.shaSet['kiorly-clinic'] = 'f'.repeat(40); noGo(m, 'G02', 'STALE');
});
test('NEGATIVE stale: candidate moved on (new SHA) after the evidence was produced', () => {
  const m = goodManifest(); m.candidate.repos['kiorly-marketplace'].sha = 'e'.repeat(40);
  const r = ev(m); assert.equal(r.verdict, VERDICT_NO_GO); assert.equal(eff(r, 'G03'), 'STALE');
});
test('NEGATIVE stale: evidence missing a SHA for an applicable repo', () => {
  const m = goodManifest(); delete gate(m, 'G04').evidence.shaSet['kiorly-marketplace']; noGo(m, 'G04', 'STALE');
});
test('NEGATIVE stale when contracts, flags, config, migrations or infrastructure change', () => {
  for (const k of ['contracts', 'config']) {
    const m = goodManifest(); m.candidate.fingerprints[k] = `sha256:${'9'.repeat(64)}`; noGo(m, 'G06', 'STALE');
  }
  for (const k of ['flags', 'migrations', 'infrastructure']) {
    const m = goodManifest(); gate(m, 'G07').dependsOn = [k]; gate(m, 'G07').evidence.fingerprints = { [k]: m.candidate.fingerprints[k] };
    assert.equal(ev(m).verdict, VERDICT_ELIGIBLE, 'control');
    m.candidate.fingerprints[k] = `sha256:${'8'.repeat(64)}`; noGo(m, 'G07', 'STALE');
  }
});
test('NEGATIVE stale when the candidate fingerprint was never computed (cannot prove currency)', () => {
  const m = goodManifest(); m.candidate.fingerprints.contracts = null; noGo(m, 'G08', 'STALE');
});
test('NEGATIVE expired or too-old evidence is STALE', () => {
  const a = goodManifest(); gate(a, 'G11').evidence.validUntilUtc = '2026-12-20T11:59:59Z'; noGo(a, 'G11', 'STALE');
  const b = goodManifest(); b.evaluationPolicy.maxEvidenceAgeHours = 1; noGo(b, 'G11', 'STALE');
});
test('NEGATIVE skipped test: any skipped step voids the evidence', () => {
  const m = goodManifest(); gate(m, 'G14').evidence.skipped = 1; noGo(m, 'G14', 'FAIL');
});
test('NEGATIVE mock-only evidence blocks the real-world claim, by flag and by kind', () => {
  const a = goodManifest(); gate(a, 'G05').evidence.mockOnly = true; noGo(a, 'G05', 'BLOCKED');
  const b = goodManifest(); gate(b, 'G05').evidence.kind = 'MOCK'; gate(b, 'G05').requiredEvidenceKinds = ['REAL_TEST', 'MOCK']; noGo(b, 'G05', 'BLOCKED');
});
test('NEGATIVE fixture or document evidence is refused where REAL_TEST is required', () => {
  for (const k of ['FIXTURE', 'DOCUMENT']) { const m = goodManifest(); gate(m, 'G06').evidence.kind = k; noGo(m, 'G06', 'BLOCKED'); }
});
test('NEGATIVE incompatible environment (evidence from outside the allowed TEST environment)', () => {
  const m = goodManifest(); gate(m, 'G18').evidence.environment = 'production'; noGo(m, 'G18', 'FAIL');
});
test('NEGATIVE PASS without evidence, without artifact link, or with a standing blocker', () => {
  const a = goodManifest(); gate(a, 'G13').evidence = null; noGo(a, 'G13', 'NOT_RUN');
  const b = goodManifest(); gate(b, 'G13').evidence.artifactLink = null; noGo(b, 'G13', 'BLOCKED');
  const c = goodManifest(); gate(c, 'G13').blocker = 'open critical item'; noGo(c, 'G13', 'BLOCKED');
});
test('NEGATIVE reviewer required but missing, or the owner reviewing their own gate', () => {
  const a = goodManifest(); gate(a, 'G17').reviewer = null; noGo(a, 'G17', 'BLOCKED');
  const b = goodManifest(); gate(b, 'G17').reviewer = gate(b, 'G17').owner; noGo(b, 'G17', 'BLOCKED');
});
test('NEGATIVE evidence dated in the future is refused', () => {
  const m = goodManifest(); gate(m, 'G15').evidence.executedAtUtc = '2026-12-21T00:00:00Z'; gate(m, 'G15').evidence.validUntilUtc = '2026-12-25T00:00:00Z'; noGo(m, 'G15', 'FAIL');
});
test('NEGATIVE remote head moved after the candidate was fixed makes dependent gates STALE', () => {
  const heads = { 'kiorly-clinic': 'd'.repeat(40) };
  const r = ev(goodManifest(), { remoteHeads: heads }); assert.equal(r.verdict, VERDICT_NO_GO); assert.ok(r.candidateIssues.some((i) => /behind remote head/.test(i))); assert.equal(eff(r, 'G01'), 'STALE');
});
test('NEGATIVE policy that omits a mandatory gate, duplicate or unknown gates refuse', () => {
  const a = goodManifest(); a.evaluationPolicy.mandatoryGates = a.evaluationPolicy.mandatoryGates.filter((g) => g !== 'G20').concat('G01'); assert.equal(ev(a).verdict, VERDICT_NO_GO);
  const b = goodManifest(); b.gates.push({ ...structuredClone(gate(b, 'G01')) }); assert.equal(ev(b).verdict, VERDICT_NO_GO);
});
test('NEGATIVE malformed manifest is INVALID (exit 2), never eligible', () => {
  const a = goodManifest(); delete a.candidate; const r = ev(a); assert.equal(r.verdict, VERDICT_INVALID); assert.equal(r.exitCode, 2);
  const b = goodManifest(); gate(b, 'G01').status = 'DONE'; assert.equal(ev(b).exitCode, 2);
  const c = goodManifest(); gate(c, 'G01').extra = 1; assert.equal(ev(c).exitCode, 2);
  const d = goodManifest(); d.candidate.repos['kiorly-clinic'].sha = 'main'; assert.equal(ev(d).exitCode, 2);
});
test('the evaluator cannot be talked into eligibility by founderApproval alone', () => {
  const m = goodManifest(); gate(m, 'G01').status = 'FAIL'; m.founderApproval = { approved: true, approvedBy: 'someone', candidateId: m.candidate.id };
  assert.equal(ev(m).verdict, VERDICT_NO_GO);
});

test('CLI exit codes: 0 eligible, 1 refused, 2 invalid (CI-friendly)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lg-')); const run = (m) => { const p = join(dir, 'm.json'); writeFileSync(p, typeof m === 'string' ? m : JSON.stringify(m)); return spawnSync('node', [join(HERE, '..', 'launch-eval.mjs'), '--manifest', p, '--now', NOW, '--quiet'], { encoding: 'utf8' }); };
  const ok = run(goodManifest()); assert.equal(ok.status, 0); assert.match(ok.stdout, /ELIGIBLE_FOR_FOUNDER_REVIEW/);
  const bad = goodManifest(); gate(bad, 'G03').status = 'FAIL'; const r1 = run(bad); assert.equal(r1.status, 1); assert.match(r1.stdout, /NO_GO/);
  assert.equal(run('{not json').status, 2);
  assert.equal(spawnSync('node', [join(HERE, '..', 'launch-eval.mjs'), '--manifest', join(dir, 'absent.json'), '--quiet']).status, 2);
});

test('the committed real manifest is schema-valid and CURRENTLY REFUSED (no launch)', () => {
  const real = JSON.parse(readFileSync(join(HERE, '..', 'launch-manifest.json'), 'utf8'));
  const r = evaluate(real);
  assert.notEqual(r.verdict, VERDICT_INVALID, JSON.stringify(r.candidateIssues));
  assert.equal(r.verdict, VERDICT_NO_GO);
  assert.equal(real.gates.length, 20);
  assert.equal(real.founderApproval.approved, false);
  assert.equal(r.summary.PASS, real.gates.filter((g) => g.status === 'PASS').length, 'no gate may claim PASS that the evaluator does not confirm');
});
test('the committed real manifest contains no obvious secrets or private-prompt text', () => {
  const text = readFileSync(join(HERE, '..', 'launch-manifest.json'), 'utf8');
  assert.doesNotMatch(text, /AKIA[0-9A-Z]{16}|-----BEGIN|ghp_[A-Za-z0-9]{20}|password\s*[:=]/i);
  assert.doesNotMatch(text, /BEGIN EXECUTION PROMPT|Claude, act as/);
});
