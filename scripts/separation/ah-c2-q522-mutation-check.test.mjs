// Q-522 rev 2 (kimi CHANGES_REQUESTED at c96186c50): the mutation-check CLI entrypoint must run main() whatever path
// names the script (realpath on both sides; an unresolvable invoked path is exit 2, never a silent exit 0), and bad
// flag values must be usage refusals. FIXTURE_TESTED only: offline subprocess calls, temp dirs, no network, no writes
// to the checkout. These tests do not re-run the 14 mutants (the Q-476 suite is covered by the harness itself).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exitCodeFor, parseArgs, selfCheck } from './ah-c2-q522-mutation-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = realpathSync(join(HERE, 'ah-c2-q522-mutation-check.mjs'));
const spawn = (script, args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 60_000 });
const badOnly = (script, label) => {
  const r = spawn(script, ['--only', 'NOPE']);
  assert.equal(r.status, 2, `${label}: rc=${r.status} stdout=${JSON.stringify(r.stdout.slice(0, 200))} stderr=${r.stderr}`);
  assert.equal(r.stdout, '', label);
  assert.match(r.stderr, /usage error: unknown mutant id\(s\): NOPE/, label);
};
const selfCheckThrough = (script, label) => {
  const r = spawn(script, ['--self-check']);
  assert.equal(r.status, 0, `${label}: ${r.stderr}`);
  assert.match(r.stdout, /^self-check OK: 14 mutants, 15 edit targets unique, 10 test files present\n$/, label);
};

// ---------------------------------------------------------------- exported helpers (pure)
test('parseArgs: bare, empty or flag-like flag values and unknown flags are refused; valid forms parse', () => {
  for (const argv of [['--out'], ['--out', '--json'], ['--only'], ['--only', '--json'], ['--out='], ['--only='], ['--unknown'], ['M01'], ['--only', 'NOPE'], ['--only', 'M01,NOPE']]) {
    const p = parseArgs(argv);
    assert.equal(p.ok, false, JSON.stringify(argv));
    assert.match(p.message, /missing value for|unknown argument|unknown mutant id|needs at least one/, JSON.stringify(argv));
  }
  assert.deepEqual(parseArgs(['--only', 'M01,M04', '--out', '/tmp/x.json', '--json']), { ok: true, only: ['M01', 'M04'], out: '/tmp/x.json', json: true, selfCheck: false, help: false });
  assert.deepEqual(parseArgs(['--self-check']), { ok: true, only: null, out: null, json: false, selfCheck: true, help: false });
});

test('exitCodeFor: setupError is 2; baselineFailure/surviving/mismatch is 1; ok is 0', () => {
  assert.equal(exitCodeFor({ setupError: null, baselineFailure: null, summary: { ok: true } }), 0);
  assert.equal(exitCodeFor({ setupError: null, baselineFailure: null, summary: { ok: false } }), 1);
  assert.equal(exitCodeFor({ setupError: null, baselineFailure: 'baseline red', summary: { ok: false } }), 1);
  assert.equal(exitCodeFor({ setupError: 'M03: target text found 0', baselineFailure: null, summary: { ok: false } }), 2);
});

test('selfCheck: all 14 mutant edit targets occur exactly once, 10 test files exist, manifest unchanged', () => {
  const r = selfCheck();
  assert.equal(r.ok, true, JSON.stringify(r.failures));
  assert.equal(r.mutants, 14);
  assert.equal(r.editTargets, 15);
  assert.equal(r.testFiles, 10);
});

// ---------------------------------------------------------------- CLI entrypoint through the path variants
test('CLI control (realpath): main() runs — invalid --only is rc 2, --self-check is rc 0', () => {
  badOnly(CLI, 'realpath');
  selfCheckThrough(CLI, 'realpath');
});

test('CLI: a symlink file to the script still runs main() (never a silent exit 0) and honors --out', () => {
  const d = mkdtempSync(join(tmpdir(), 'q522-link-'));
  try {
    const link = join(d, 'mutate.mjs'); symlinkSync(CLI, link);
    badOnly(link, 'symlink file');
    selfCheckThrough(link, 'symlink file');
    const out = join(d, 'self-check.json');
    const r = spawn(link, ['--self-check', '--out', out]);
    assert.equal(r.status, 0, r.stderr);
    const j = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(j.mode, 'self-check'); assert.equal(j.ok, true); assert.equal(j.mutants, 14); assert.equal(j.editTargets, 15);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: the script through a symlinked parent directory still runs main()', () => {
  const d = mkdtempSync(join(tmpdir(), 'q522-dirlink-'));
  try {
    const dir = join(d, 'sep'); symlinkSync(HERE, dir, 'dir');
    const script = join(dir, 'ah-c2-q522-mutation-check.mjs');
    badOnly(script, 'symlinked parent');
    selfCheckThrough(script, 'symlinked parent');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: a copy addressed under /tmp (a symlink to /private/tmp on macOS) still runs main()', { skip: existsSync('/tmp') ? false : 'no /tmp' }, () => {
  const d = mkdtempSync('/tmp/q522-copy-');
  try {
    const copy = join(d, 'ah-c2-q522-mutation-check.mjs'); copyFileSync(CLI, copy);
    badOnly(copy, '/tmp copy');
    const h = spawn(copy, ['--help']);
    assert.equal(h.status, 0, h.stderr); assert.match(h.stdout, /usage: node scripts\/separation\/ah-c2-q522-mutation-check\.mjs/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('CLI: an unresolvable invoked path fails closed with exit 2 and a message (never a silent exit 0)', () => {
  const src = `process.argv[1] = ${JSON.stringify(join(tmpdir(), 'q522-no-such-dir', 'ah-c2-q522-mutation-check.mjs'))}; await import(${JSON.stringify(pathToFileURL(CLI).href)});`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', src], { encoding: 'utf8' });
  assert.equal(r.status, 2, r.stderr); assert.equal(r.stdout, ''); assert.match(r.stderr, /refused: .*script path/);
});

test('CLI: bare/flag-like flag values, unknown flags and an unusable --out directory are usage refusals (exit 2, no file)', () => {
  const d = mkdtempSync(join(tmpdir(), 'q522-args-'));
  try {
    for (const args of [['--out'], ['--out', '--json'], ['--only'], ['--only', '--json'], ['--out=foo'], ['--only=M01'], ['--verbose'], ['--only', 'NOPE']]) {
      const r = spawn(CLI, args);
      assert.equal(r.status, 2, `${JSON.stringify(args)}: ${r.stderr}`); assert.match(r.stderr, /usage error:/, JSON.stringify(args));
    }
    const badDir = join(d, 'no-such-dir', 'out.json');
    const r = spawn(CLI, ['--out', badDir]);
    assert.equal(r.status, 2, r.stderr); assert.match(r.stderr, /cannot write --out/);
    assert.equal(existsSync(badDir), false);
    const r2 = spawn(CLI, ['--self-check', '--out', badDir]);
    assert.equal(r2.status, 2, r2.stderr); assert.match(r2.stderr, /cannot write --out/);
    assert.equal(existsSync(badDir), false);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
