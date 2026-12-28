// Q-496: C5/C8 evidence-record validator dry-run harness. SCRATCH only: synthetic records, temp dirs, never evidence.
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const SEP_DOCS = join(ROOT, '_docs', 'separation');
const C5 = join(SEP_DOCS, 'C5_WINDOW_RUNBOOK_2026-12-28.md');
const C8 = join(SEP_DOCS, 'C8_WINDOW_RUNBOOK_2026-12-28.md');
const MANIFEST = join(SEP_DOCS, 'ah-c2-manifest.json');
const HARNESS = join(HERE, 'ah-c2-validator-dry-run.mjs');
const SPARSE_OK = existsSync(C5) && existsSync(C8) && existsSync(MANIFEST);
const test = (name, fn) => nodeTest(name, { skip: !SPARSE_OK && 'runbooks outside sparse checkout' }, fn);
const load = () => import('./ah-c2-validator-dry-run.mjs');
const read = (p) => readFileSync(p, 'utf8');
const manifest = () => JSON.parse(read(MANIFEST));

const ROW5_ENV = 'environment LOCAL not allowed by row 5 (TEST); a TEST criterion needs TEST output';
const EXPECTED_CASES = {
  'P-C5': { exit: 0, refusals: [], harness: [] },
  'P-C8': { exit: 0, refusals: [], harness: [] },
  'N-C5-actual-one-byte': { exit: 2, refusals: ['actual differs from expected'], harness: [] },
  'N-C8-actual-one-byte': { exit: 2, refusals: ['actual differs from expected'], harness: [] },
  'N-C5-command-one-byte': { exit: 0, refusals: [], harness: ['COMMAND_NOT_IN_RUNBOOK C5-A1'] },
  'N-C8-command-one-byte': { exit: 0, refusals: [], harness: ['COMMAND_NOT_IN_RUNBOOK C8-L1'] },
  'N-C5-unknown-key': { exit: 2, refusals: ['unknown key "scratchLabel"'], harness: [] },
  'N-C5-criterion-15': { exit: 2, refusals: ['criterion must be an integer 1..14 (criterion 15 is never evidenced here, only the founder signs)'], harness: [] },
  'N-C8-as-criterion-5': {
    exit: 2,
    refusals: [
      'row 5 metric nonowned_tables_undocumented missing from measured',
      'row 5 metric quarantine_rows missing from measured',
      'row 5 metric quarantine_hash_equal missing from measured',
    ],
    harness: [],
  },
  'N-C8-missing-command': { exit: 2, refusals: ['missing key "command"', 'command must be a non-empty string'], harness: [] },
  'N-C5-environment-local': { exit: 2, refusals: [ROW5_ENV], harness: [] },
  'N-C8-environment-local': { exit: 2, refusals: ['environment LOCAL not allowed by row 8 (TEST); a TEST criterion needs TEST output'], harness: [] },
  'N-C5-class-local-verified': { exit: 2, refusals: [ROW5_ENV, 'evidenceClass LOCAL_VERIFIED is never criterion evidence (rehearsal and tool tests only)'], harness: [] },
  'N-C8-kind-fixture-tested': { exit: 2, refusals: ['kind FIXTURE_TESTED not accepted by row 8 (needs MEASURED)'], harness: [] },
  'N-C5-outside-manifest-dir': { exit: 2, refusals: ['record path must be relative and inside the manifest directory'], harness: [] },
};

function treeDigest(dir) {
  const h = createHash('sha256');
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else h.update(`${relative(dir, p)}\0${st.size}\0`).update(readFileSync(p));
    }
  };
  walk(dir);
  return h.digest('hex');
}

test('C5 steps are extracted from runbook section 4 byte-for-byte, Part A then Part B', async () => {
  const { extractC5Steps } = await load();
  const text = read(C5);
  const steps = extractC5Steps(text);
  assert.deepEqual(steps.map((s) => s.id), ['C5-A1', 'C5-A2', 'C5-A3', 'C5-A4', 'C5-A5', 'C5-B6', 'C5-B7']);
  for (const s of steps) {
    assert.ok(s.command.length > 0, s.id);
    assert.ok(text.includes(`| ${s.step} | ${s.command} |`), `${s.id} command is a verbatim runbook cell`);
  }
  assert.match(steps[0].command, /mode=plan/);
  assert.match(steps[6].command, /catalog-ownership-diff\.mjs/);
});

test('C8 command lines are extracted from the section 4 block byte-for-byte (comments dropped)', async () => {
  const { extractC8Steps } = await load();
  const text = read(C8);
  const steps = extractC8Steps(text);
  assert.ok(steps.length >= 7, `at least 7 lines, got ${steps.length}`);
  steps.forEach((s, i) => assert.equal(s.id, `C8-L${i + 1}`));
  for (const s of steps) {
    assert.ok(text.split('\n').includes(s.command), `${s.id} is a verbatim runbook line`);
    assert.match(s.command, /node scripts\/provider-group-sync\.mjs (verify|orphans) /);
    assert.ok(!s.command.startsWith('#'));
  }
  assert.equal(steps.filter((s) => s.subcommand === 'orphans').length, 3);
  assert.ok(steps.filter((s) => s.subcommand === 'verify').length >= 4);
  assert.deepEqual([...new Set(steps.map((s) => s.group))].sort(), ['MARKETPLACE', 'PLATFORM', 'PROVIDER']);
});

test('C5 canonical expected line comes from runbook section 5 and matches the manifest row 5 thresholds', async () => {
  const { extractC5Expected, parseMetricLine } = await load();
  const line = extractC5Expected(read(C5));
  const row = manifest().rows.find((r) => r.id === 5);
  const want = Object.fromEntries(row.threshold.checks.map((c) => [c.metric, c.value]));
  assert.deepEqual(parseMetricLine(line), want);
});

test('extraction fails closed on a runbook without the step table or command block', async () => {
  const { extractC5Steps, extractC8Steps, extractC5Expected } = await load();
  assert.throws(() => extractC5Steps('# C5\n\n## 4. Window commands\n\nno table\n\n## 5. Evidence\n'), /RUNBOOK_PARSE C5/);
  assert.throws(() => extractC8Steps('# C8\n\n## 4. Window runbook\n\nno block\n\n## 5. Metrics\n'), /RUNBOOK_PARSE C8/);
  assert.throws(() => extractC5Expected('# C5\n\n## 5. Evidence shape\n\nno example\n'), /RUNBOOK_PARSE C5/);
});

test('a one-byte runbook wording change makes a record built from the old wording drift', async () => {
  const { extractC5Steps, extractC8Steps, buildC5Record, buildC8Record, commandDrift, extractC5Expected } = await load();
  const c5 = read(C5);
  const c8 = read(C8);
  const m = manifest();
  const s5 = extractC5Steps(c5);
  const s8 = extractC8Steps(c8);
  const r5 = buildC5Record({ steps: s5, expected: extractC5Expected(c5), manifest: m });
  const r8 = buildC8Record({ steps: s8, manifest: m });
  assert.deepEqual(commandDrift(r5, s5), []);
  assert.deepEqual(commandDrift(r8, s8), []);
  const c5Changed = c5.replace(s5[1].command, s5[1].command.replace('--env test', '--env tesT'));
  assert.notEqual(c5Changed, c5);
  assert.deepEqual(commandDrift(r5, extractC5Steps(c5Changed)), ['COMMAND_NOT_IN_RUNBOOK C5-A2']);
  const c8Changed = c8.replace(s8[2].command, s8[2].command.replace('--kernel', '--kerneL'));
  assert.deepEqual(commandDrift(r8, extractC8Steps(c8Changed)), ['COMMAND_NOT_IN_RUNBOOK C8-L3']);
});

test('synthetic records copy the runbook commands verbatim and carry expected === actual', async () => {
  const { extractC5Steps, extractC8Steps, buildC5Record, buildC8Record, extractC5Expected } = await load();
  const m = manifest();
  const s5 = extractC5Steps(read(C5));
  const s8 = extractC8Steps(read(C8));
  const r5 = buildC5Record({ steps: s5, expected: extractC5Expected(read(C5)), manifest: m });
  const r8 = buildC8Record({ steps: s8, manifest: m });
  assert.equal(r5.command, s5.map((s) => s.command).join('\n'));
  assert.equal(r8.command, s8.map((s) => s.command).join('\n'));
  for (const [r, id] of [[r5, 5], [r8, 8]]) {
    assert.equal(r.criterion, id);
    assert.equal(r.kind, 'MEASURED');
    assert.equal(r.environment, 'TEST');
    assert.equal(r.expected, r.actual);
    assert.equal(r.skipped, 0);
    assert.equal(r.mockOnly, false);
    assert.match(r.notes, /^SCRATCH /);
    assert.match(r.runId, /scratch/);
  }
  assert.equal(r8.measured.databases_checked, 3);
  assert.equal(r8.measured.bad_tables, 0);
  assert.equal(r8.measured.verify_runs, s8.filter((s) => s.subcommand === 'verify').length);
  assert.equal(r8.measured.orphan_runs, 3);
});

test('dry run: positives accepted, every negative refused with the exact validator (or harness) code', async () => {
  const { runDryRun } = await load();
  const root = mkdtempSync(join(tmpdir(), 'q496-test-'));
  try {
    const res = runDryRun({ tmpRoot: root });
    assert.deepEqual(res.cases.map((c) => c.id).sort(), Object.keys(EXPECTED_CASES).sort());
    for (const c of res.cases) {
      const want = EXPECTED_CASES[c.id];
      assert.equal(c.observed.exit, want.exit, `${c.id} exit`);
      assert.deepEqual(c.observed.refusals, want.refusals, `${c.id} refusals`);
      assert.deepEqual(c.observed.harness, want.harness, `${c.id} harness refusals`);
      assert.equal(c.pass, true, c.id);
    }
    assert.equal(res.ok, true);
    const pos = res.cases.find((c) => c.id === 'P-C5');
    assert.match(pos.observed.stdout, /^ah-c2-evidence-record\/1 OK c5-positive\.json sha256=[0-9a-f]{64}$/m);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('guard: harness writes only inside its temp dir, labels every line SCRATCH, and never touches the manifest or evidence dirs', () => {
  const root = mkdtempSync(join(tmpdir(), 'q496-guard-'));
  const before = treeDigest(SEP_DOCS);
  const manifestBefore = read(MANIFEST);
  try {
    const kept = spawnSync(process.execPath, [HARNESS, '--tmp-root', root, '--keep'], { encoding: 'utf8' });
    assert.equal(kept.status, 0, kept.stderr);
    const lines = kept.stdout.trimEnd().split('\n');
    assert.ok(lines.length > 3);
    for (const l of lines) assert.match(l, /^SCRATCH /);
    assert.match(kept.stdout, /MEASURED-SCRATCH/);
    assert.match(kept.stdout, /never evidence/);
    const top = readdirSync(root);
    assert.equal(top.length, 1);
    assert.match(top[0], /^q496-scratch-/);

    const cleaned = spawnSync(process.execPath, [HARNESS, '--tmp-root', root], { encoding: 'utf8' });
    assert.equal(cleaned.status, 0, cleaned.stderr);
    assert.equal(readdirSync(root).length, 1, 'a run without --keep leaves no temp dir behind');

    assert.equal(treeDigest(SEP_DOCS), before, '_docs/separation unchanged');
    assert.equal(read(MANIFEST), manifestBefore, 'manifest unchanged: nothing registered');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('guard: a temp root inside the repository (or the evidence directory) is refused before any write', () => {
  const before = treeDigest(SEP_DOCS);
  for (const bad of [join(SEP_DOCS, 'evidence'), SEP_DOCS, ROOT]) {
    const r = spawnSync(process.execPath, [HARNESS, '--tmp-root', bad], { encoding: 'utf8' });
    assert.equal(r.status, 2, bad);
    assert.match(r.stderr, /SCRATCH_GUARD/);
    assert.equal(r.stdout, '');
  }
  assert.equal(treeDigest(SEP_DOCS), before);
});
