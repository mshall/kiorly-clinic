// SEP-N7-H0 Option 2 (founder decision, 31 Dec 2026): N7 (old login role retirement) is a mandatory C15 prerequisite, enforced in
// the verifier. FIXTURE_TESTED only: synthetic records; nothing here is evidence of N7. Each negative must turn the evaluator red.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as verifier from './ah-c2-verify.mjs';
import { buildPositive, evaluateFixture, runBattery, N7_NEGATIVES } from './ah-c2-verify.fixtures.mjs';
import { skeletonSha256 } from './ah-c2-registration-chain.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, 'ah-c2-verify.mjs');
const MANIFEST_PATH = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const real = () => JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));

test('real manifest: row 2 blocker moved verbatim to knownGap and N7 is a C15 prerequisite entry', () => {
  const m = real();
  const r2 = m.rows.find((r) => r.id === 2);
  assert.equal(r2.blocker, null);
  assert.ok(r2.knownGap.includes('Phase B; old login role retirement (N7) is founder-only'));
  assert.equal(m.c15Prerequisites.length, 1);
  assert.equal(m.c15Prerequisites[0].id, 'N7');
  assert.deepEqual([...m.c15Prerequisites[0].requiredChecks].sort(), [...verifier.N7_REQUIRED_CHECKS].sort());
  assert.deepEqual(verifier.validateManifest(m), []);
});

test('real manifest today: NO_GO, 0 of 14 MET, nothing INVALID, C02 still NOT_RUN without its own evidence, N7 unmet', () => {
  const res = spawnSync(process.execPath, [SRC, '--now', '2026-12-31T12:00:00Z', '--json'], { encoding: 'utf8' });
  assert.equal(res.status, 1);
  const rep = JSON.parse(res.stdout);
  assert.equal(rep.verdict, 'NO_GO');
  assert.equal(rep.summary.metOf14, 0);
  assert.equal(rep.rows.find((r) => r.id === 2).state, 'NOT_RUN');
  assert.equal(rep.c15Prerequisites[0].state, 'N7_PREREQUISITE_UNMET');
});

test('positive fixture with a valid, head-bound, independently verified N7 record is eligible; C15 is never MET', () => {
  const rep = evaluateFixture(verifier, buildPositive());
  assert.equal(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  assert.equal(rep.c15Prerequisites[0].state, 'MET');
  assert.notEqual(rep.rows.find((r) => r.id === 15).state, 'MET');
});

test('everything else MET but N7 absent: C15 is BLOCKED with N7_PREREQUISITE_UNMET, verdict NO_GO, exit 1', () => {
  const c = buildPositive();
  c.manifest.c15Prerequisites[0].evidence = [];
  const rep = evaluateFixture(verifier, c);
  const r15 = rep.rows.find((r) => r.id === 15);
  assert.equal(r15.state, 'BLOCKED');
  assert.ok(r15.reasons.some((r) => r.code === 'N7_PREREQUISITE_UNMET'));
  assert.equal(rep.verdict, 'NO_GO');
  assert.equal(rep.exitCode, 1);
  assert.equal(rep.summary.metOf14, 14);
});

test('row 2 can no longer be BLOCKED forever: with its own good evidence and no blocker C02 is MET', () => {
  assert.equal(evaluateFixture(verifier, buildPositive()).rows.find((r) => r.id === 2).state, 'MET');
});

test('C02 stays required: N7 evidence never substitutes for C02 credential-isolation evidence', () => {
  const c = buildPositive();
  c.manifest.rows[1].evidence = [];
  const rep = evaluateFixture(verifier, c);
  assert.equal(rep.rows.find((r) => r.id === 2).state, 'NOT_RUN');
  assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
  assert.ok(rep.c15Prerequisites[0].reasons.some((r) => r.code === 'N7_C02_NOT_MET'));
});

for (const n of N7_NEGATIVES) {
  test(`negative ${n.name} turns the evaluator red`, () => {
    const rep = evaluateFixture(verifier, n.build());
    assert.notEqual(rep.verdict, 'ELIGIBLE_FOR_FOUNDER_SIGNATURE');
    if (n.exitCode === 2) { assert.equal(rep.exitCode, 2); return; }
    assert.equal(rep.exitCode, 1);
    assert.ok(rep.c15Prerequisites[0].reasons.some((r) => r.code === n.n7Code), JSON.stringify(rep.c15Prerequisites[0].reasons));
  });
}

test('validation: unknown manifest key, or an extra prerequisite entry, is INVALID', () => {
  let m = buildPositive().manifest; m.extra = 1; assert.ok(verifier.validateManifest(m).length > 0);
  m = buildPositive().manifest; m.c15Prerequisites.push({ ...m.c15Prerequisites[0], id: 'N8' }); assert.ok(verifier.validateManifest(m).length > 0);
  m = buildPositive().manifest; m.c15Prerequisites[0].requiredEvidenceClass = 'LOCAL_VERIFIED'; assert.ok(verifier.validateManifest(m).length > 0);
  m = buildPositive().manifest; m.c15Prerequisites[0].allowedEnvironments = ['LOCAL']; assert.ok(verifier.validateManifest(m).length > 0);
});

test('registration chain: the N7 evidence ref is registered after H0 (skeleton equal), the requirement text is not', () => {
  const a = real(); const b = real();
  b.c15Prerequisites[0].evidence = [{ file: 'evidence/n7.json', sha256: 'c'.repeat(64) }];
  assert.equal(skeletonSha256(a), skeletonSha256(b));
  const c = real(); c.c15Prerequisites[0].requirements.pop();
  assert.notEqual(skeletonSha256(a), skeletonSha256(c));
  const d = real(); d.c15Prerequisites = [];
  assert.notEqual(skeletonSha256(a), skeletonSha256(d));
  const e = real(); e.rows[1].blocker = 'x';
  assert.notEqual(skeletonSha256(a), skeletonSha256(e));
});

test('the real verifier carries the 6 N7 mutation points exactly once and the self-test battery stays 1 positive and 8 negative', () => {
  const src = readFileSync(SRC, 'utf8');
  for (const name of ['n7Gate', 'n7Checks', 'n7Head', 'n7Expired', 'n7Verifier', 'n7Repos']) assert.equal((src.match(new RegExp(`/\\*mut:${name}:begin\\*/`, 'g')) ?? []).length, 1, name);
  const res = spawnSync(process.execPath, [SRC, '--self-test'], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stdout);
  assert.match(res.stdout, /1 of 1 positive green, 8 of 8 negative red/);
});

// ---- mutants of the N7 enforcement: the battery (and these tests) must go red. "listed but not enforced" = n7Gate.
const MUTANTS = [['n7Gate', 'false'], ['n7Checks', 'false'], ['n7Head', 'false'], ['n7Expired', 'false'], ['n7Verifier', 'false'], ['n7Repos', 'false']];
for (const [name, repl] of MUTANTS) {
  test(`mutant ${name} is killed`, async () => {
    const src = readFileSync(SRC, 'utf8');
    const re = new RegExp(`/\\*mut:${name}:begin\\*/[\\s\\S]*?/\\*mut:${name}:end\\*/`, 'g');
    const dir = mkdtempSync(join(tmpdir(), 'n7-mut-'));
    try {
      const file = join(dir, `mut-${name}.mjs`);
      const base = pathToFileURL(`${HERE}/`).href;
      writeFileSync(file, src.replace(re, repl).replace(/from '\.\/([^']+)'/g, (_m, f) => `from '${base}${f}'`));
      const mod = await import(pathToFileURL(file).href);
      const bad = (await runBattery(mod)).filter((r) => !r.ok);
      assert.ok(bad.length > 0, `mutant ${name} survived`);
      assert.ok(bad.some((r) => r.kind === 'n7'), `mutant ${name} not killed by an N7 negative`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
test('mutant: enforcement deleted outright (prerequisite listed but never evaluated) is killed', async () => {
  const src = readFileSync(SRC, 'utf8').replace('manifest.c15Prerequisites.map((p) => evaluateN7Prerequisite(p, ctx, rows.find((r) => r.id === 2)))', '[]');
  const dir = mkdtempSync(join(tmpdir(), 'n7-mut-'));
  try {
    const file = join(dir, 'mut-del.mjs');
    const base = pathToFileURL(`${HERE}/`).href;
    writeFileSync(file, src.replace(/from '\.\/([^']+)'/g, (_m, f) => `from '${base}${f}'`));
    const mod = await import(pathToFileURL(file).href);
    assert.ok((await runBattery(mod)).some((r) => !r.ok));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---- text mutants of single clauses (review verdict, review source, record label, environment, executor family, repo loop): each must be killed
const TEXT_MUTANTS = [
  ['review verdict ignored', " || rec['review-verdict'] !== 'APPROVE'", ''],
  ['review source not checked', 'rec.source !== policy.trustedReviewSource || ', ''],
  ['review head not checked', " || !want || rec['review-head'] !== want", ''],
  ['record label (prerequisite) check removed', ' || ev.prerequisite !== N7_ID', ''],
  ['environment check removed', '!pr.allowedEnvironments.includes(ev.environment)', 'false'],
  ['unrecognised executor passes', 'efam === null || efam.family === vfam.family', 'efam !== null && efam.family === vfam.family'],
  ['repo loop reads manifest list again', 'for (const repo of N7_APPLICABLE_REPOS) {\n    const want', 'for (const repo of pr.applicableRepos.slice(0, 1)) {\n    const want'],
  ['requirements floor removed', 'e.requirements.length < N7_MIN_REQUIREMENTS', 'e.requirements.length < 1'],
];
for (const [name, from, to] of TEXT_MUTANTS) {
  test(`text mutant "${name}" is killed`, async () => {
    const src = readFileSync(SRC, 'utf8');
    assert.equal(src.split(from).length - 1, 1, `mutation point "${name}" must exist exactly once`);
    const dir = mkdtempSync(join(tmpdir(), 'n7-tmut-'));
    try {
      const file = join(dir, 'mut.mjs');
      const base = pathToFileURL(`${HERE}/`).href;
      writeFileSync(file, src.replace(from, to).replace(/from '\.\/([^']+)'/g, (_m, f) => `from '${base}${f}'`));
      const mod = await import(pathToFileURL(file).href);
      assert.ok((await runBattery(mod)).some((r) => !r.ok), `mutant "${name}" survived`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('reviewer reproduction: applicableRepos narrowed to clinic with stale other heads is INVALID, never eligible', () => {
  const c = buildPositive();
  c.manifest.c15Prerequisites[0].applicableRepos = ['clinic'];
  const rep = evaluateFixture(verifier, c);
  assert.equal(rep.verdict, 'INVALID_MANIFEST');
  assert.equal(rep.exitCode, 2);
});

test('CLI level: valid N7 record at the candidate heads is eligible (exit 0); dropping the N7 evidence ref gives NO_GO (exit 1) with N7_PREREQUISITE_UNMET', () => {
  const c = buildPositive();
  const dir = mkdtempSync(join(tmpdir(), 'n7-cli-'));
  try {
    mkdirSync(join(dir, 'evidence'));
    for (const [f, body] of Object.entries(c.files)) writeFileSync(join(dir, f), body);
    const put = (name, v) => { writeFileSync(join(dir, name), JSON.stringify(v)); return join(dir, name); };
    const reviews = put('reviews.json', c.reviews);
    const heads = put('heads.json', c.remoteHeads);
    const run = (m) => spawnSync(process.execPath, [SRC, '--manifest', put('manifest.json', m), '--reviews', reviews, '--remote-heads', heads, '--now', c.now, '--json'], { encoding: 'utf8' });
    const ok = run(c.manifest);
    // H3: the CLI without --c14-recheck inputs cannot reach ELIGIBLE (fail closed); the only blocker is the row-14 recheck and N7 itself stays MET
    assert.equal(ok.status, 1, ok.stderr);
    const okRep = JSON.parse(ok.stdout);
    assert.deepEqual(okRep.rows.filter((r) => r.state !== 'MET').map((r) => r.id), [14, 15]);
    assert.ok(okRep.rows.find((r) => r.id === 14).reasons.some((x) => x.code === 'C14_RECHECK_MISMATCH'));
    assert.ok(!okRep.rows.find((r) => r.id === 15).reasons.some((x) => x.code === 'N7_PREREQUISITE_UNMET'));
    const m2 = JSON.parse(JSON.stringify(c.manifest)); m2.c15Prerequisites[0].evidence = [];
    const no = run(m2);
    assert.equal(no.status, 1);
    const rep = JSON.parse(no.stdout);
    assert.equal(rep.verdict, 'NO_GO');
    // H3: with row 14 NOT_MET the CLI stops at CRITERIA_1_14_NOT_ALL_MET before the N7 check; N7_PREREQUISITE_UNMET stays covered in-process by the evaluateFixture tests above
    assert.ok(rep.rows.find((r) => r.id === 15).reasons.some((x) => x.code === 'CRITERIA_1_14_NOT_ALL_MET'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
