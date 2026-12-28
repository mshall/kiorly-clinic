// Q-542 unit tests for evidence-pin-staleness.mjs (read-only evidence-pin report).
// Every fixture is synthetic and lives in a temporary directory. Tests never modify `_docs/separation/evidence/*.json`,
// never run a recorded command, and never call the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditEvidence, extractCommands, main, renderMarkdown,
} from './evidence-pin-staleness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const SCRIPT = join(HERE, 'evidence-pin-staleness.mjs');
const DOCS_PAGE = join(REPO_ROOT, '_docs', 'separation', 'EVIDENCE_PIN_STALENESS_2026-12-28.md');
const sha = (value) => createHash('sha256').update(value).digest('hex');

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'q542-evidence-pins-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(base, rel, content) {
  const target = join(base, rel);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  return target;
}

/**
 * Build a synthetic evidence directory and repo roots.
 * files: { clinic: {rel: content}, repos: {<repo-name>: {rel: content}} }
 * records: { <filename>: object | raw string }
 */
function fixture(t, { records = {}, files = {} } = {}) {
  const root = tempDir(t);
  const clinic = join(root, 'clinic');
  mkdirSync(clinic, { recursive: true });
  for (const [rel, content] of Object.entries(files.clinic ?? {})) write(clinic, rel, content);
  const roots = { clinic };
  for (const [name, repoFiles] of Object.entries(files.repos ?? {})) {
    const dir = join(root, name);
    mkdirSync(dir, { recursive: true });
    for (const [rel, content] of Object.entries(repoFiles)) write(dir, rel, content);
    roots[name] = dir;
  }
  const evidenceDir = join(root, 'evidence');
  mkdirSync(evidenceDir, { recursive: true });
  for (const [name, record] of Object.entries(records)) {
    writeFileSync(join(evidenceDir, name), typeof record === 'string' ? record : `${JSON.stringify(record, null, 2)}\n`);
  }
  return { root, clinic, roots, evidenceDir };
}

/** Relative path -> sha256 of every file below dir, for read-only assertions. */
function snapshotTree(dir) {
  const out = {};
  const walk = (current) => {
    for (const name of readdirSync(current).sort()) {
      const full = join(current, name);
      const stat = statSync(full);
      if (stat.isDirectory()) walk(full);
      else out[relative(dir, full)] = sha(readFileSync(full));
    }
  };
  walk(dir);
  return out;
}

function capture() {
  const out = [];
  const err = [];
  return { out, err, io: { out: (s) => out.push(s), err: (s) => err.push(s) } };
}

test('1. matched pins are checked, every recorded command line is listed, and the label is still UNVERIFIED', (t) => {
  const schemaBytes = 'schema bytes v1\n';
  const alpha = 'alpha bytes\n';
  const rule = 'rule bytes\n';
  const f = fixture(t, {
    files: {
      clinic: { 'pinned/a.txt': alpha, 'docs/rule.md': rule },
      repos: { 'provider-services': { 'apps/schema.prisma': schemaBytes } },
    },
    records: {
      'c4-demo.json': {
        criterion: 4,
        kind: 'MEASURED',
        overallResult: 'NOT_PASS',
        inputs: {
          'provider-services': { file: 'apps/schema.prisma', sha256: sha(schemaBytes) },
          'clinic-pinned': { file: 'pinned/a.txt', sha256: sha(alpha) },
        },
        acceptedRecord: { file: 'docs/rule.md', sha256: sha(rule) },
        command: 'node scripts/demo.mjs --schema <pinned>\nnode scripts/demo.mjs --second',
      },
    },
  });
  const report = auditEvidence({ evidenceDir: f.evidenceDir, roots: f.roots });
  assert.equal(report.commandsReran, false);
  assert.equal(report.records.length, 1);
  const rec = report.records[0];
  assert.equal(rec.label, 'UNVERIFIED');
  assert.equal(rec.pinSummary, '3/3 MATCH');
  assert.deepEqual(rec.pins.map((p) => [p.input, p.repo, p.status]), [
    ['inputs.provider-services', 'provider-services', 'MATCH'],
    ['inputs.clinic-pinned', 'clinic', 'MATCH'],
    ['acceptedRecord', 'clinic', 'MATCH'],
  ]);
  for (const pin of rec.pins) {
    assert.equal(pin.expectedSha256, pin.actualSha256);
    assert.match(pin.expectedSha256, /^[0-9a-f]{64}$/);
  }
  assert.deepEqual(rec.commands, [
    'node scripts/demo.mjs --schema <pinned>',
    'node scripts/demo.mjs --second',
  ]);
  const md = renderMarkdown(report);
  assert.match(md, /^\| c4-demo\.json \| 4 \| 3\/3 MATCH \| UNVERIFIED \| /m);
  assert.ok(md.includes('`node scripts/demo.mjs --schema <pinned>`'));
  assert.ok(md.includes('`node scripts/demo.mjs --second`'));
  for (const pin of rec.pins) assert.ok(md.includes(pin.expectedSha256), `pin table must show ${pin.expectedSha256}`);
  assert.doesNotMatch(md, /MET/);
  assert.doesNotMatch(JSON.stringify(report), /MET/);
});

test('2. hash-mismatch fixture: differing bytes are reported as MISMATCH, never relabelled and never executed', (t) => {
  const expected = sha('old bytes\n');
  const sentinel = join(tmpdir(), `q542-sentinel-${process.pid}-${Date.now()}-mismatch`);
  const f = fixture(t, {
    files: { clinic: { 'pinned/a.txt': 'new bytes\n' } },
    records: {
      'mismatch.json': {
        criterion: 4,
        inputs: { 'clinic-pinned': { file: 'pinned/a.txt', sha256: expected } },
        command: `touch '${sentinel}'`,
      },
    },
  });
  const report = auditEvidence({ evidenceDir: f.evidenceDir, roots: f.roots });
  const rec = report.records[0];
  assert.equal(rec.label, 'UNVERIFIED');
  assert.equal(rec.pins[0].status, 'MISMATCH');
  assert.equal(rec.pins[0].expectedSha256, expected);
  assert.equal(rec.pins[0].actualSha256, sha('new bytes\n'));
  assert.notEqual(rec.pins[0].actualSha256, rec.pins[0].expectedSha256);
  assert.equal(rec.pinSummary, '0/1 MATCH · MISMATCH 1');
  assert.deepEqual(rec.pinCounts, { MISMATCH: 1 });
  const md = renderMarkdown(report);
  assert.match(md, /^\| mismatch\.json \| 4 \| 0\/1 MATCH · MISMATCH 1 \| UNVERIFIED \| /m);
  assert.ok(md.includes(expected));
  assert.ok(md.includes(sha('new bytes\n')));
  assert.equal(existsSync(sentinel), false, 'the recorded command must not be executed');
});

test('3. missing-file fixture: an identified repo with no pinned file is MISSING, not a match', (t) => {
  const f = fixture(t, {
    files: {
      clinic: {},
      repos: { 'provider-services': { 'README.md': 'repo present, pinned file absent\n' } },
    },
    records: {
      'missing.json': {
        criterion: 7,
        inputs: {
          'clinic-claimed-table': { file: 'pinned/missing.md', sha256: sha('missing\n') },
          'provider-services': { file: 'apps/api/prisma/schema.prisma', sha256: sha('schema\n') },
        },
        command: 'node scripts/not-run.mjs',
      },
    },
  });
  const report = auditEvidence({ evidenceDir: f.evidenceDir, roots: f.roots });
  const rec = report.records[0];
  assert.equal(rec.label, 'UNVERIFIED');
  assert.deepEqual(rec.pins.map((p) => [p.input, p.repo, p.status, p.actualSha256]), [
    ['inputs.clinic-claimed-table', 'clinic', 'MISSING', null],
    ['inputs.provider-services', 'provider-services', 'MISSING', null],
  ]);
  assert.equal(rec.pinSummary, '0/2 MATCH · MISSING 2');
  const md = renderMarkdown(report);
  assert.match(md, /^\| missing\.json \| 7 \| 0\/2 MATCH · MISSING 2 \| UNVERIFIED \| /m);
  assert.match(md, /\| MISSING \|/);
});

test('4. unmatched fallback search is UNRESOLVED_REPO, and the same file in two repos is AMBIGUOUS_REPO', (t) => {
  const f = fixture(t, {
    files: {
      clinic: {},
      repos: {
        alpha: { 'only-in-alpha.txt': 'A\n', 'dup.txt': 'D-A\n' },
        beta: { 'dup.txt': 'D-B\n' },
      },
    },
    records: {
      'resolution.json': {
        criterion: 4,
        inputs: {
          'mystery-one': { file: 'only-in-alpha.txt', sha256: sha('A\n') },
          'mystery-two': { file: 'dup.txt', sha256: sha('D-A\n') },
          'mystery-three': { file: 'nowhere.txt', sha256: sha('none\n') },
        },
        command: 'node scripts/not-run.mjs',
      },
    },
  });
  const report = auditEvidence({ evidenceDir: f.evidenceDir, roots: f.roots });
  const rec = report.records[0];
  assert.deepEqual(rec.pins.map((p) => [p.input, p.repo, p.status, p.actualSha256]), [
    ['inputs.mystery-one', 'alpha', 'MATCH', sha('A\n')],
    ['inputs.mystery-two', null, 'AMBIGUOUS_REPO', null],
    ['inputs.mystery-three', null, 'UNRESOLVED_REPO', null],
  ]);
  assert.equal(rec.pinSummary, '1/3 MATCH · AMBIGUOUS_REPO 1 · UNRESOLVED_REPO 1');
  assert.equal(rec.label, 'UNVERIFIED');
  const md = renderMarkdown(report);
  assert.ok(md.includes('AMBIGUOUS_REPO'));
  assert.ok(md.includes('UNRESOLVED_REPO'));
  assert.ok(md.includes('| UNVERIFIED |'));
});

test('5. a record that calls itself MET is still labelled UNVERIFIED and no such label is echoed', (t) => {
  const bytes = 'claimed pass\n';
  const f = fixture(t, {
    files: { clinic: { 'pinned/a.txt': bytes } },
    records: {
      'self-claim.json': {
        criterion: 99,
        kind: 'MET',
        overallResult: 'MET',
        label: 'MET',
        status: 'MET',
        notes: 'MET by self declaration',
        inputs: { 'clinic-pinned': { file: 'pinned/a.txt', sha256: sha(bytes) } },
        command: 'node scripts/check.mjs',
      },
    },
  });
  const report = auditEvidence({ evidenceDir: f.evidenceDir, roots: f.roots });
  const rec = report.records[0];
  assert.equal(rec.label, 'UNVERIFIED');
  assert.equal(rec.pinSummary, '1/1 MATCH');
  const md = renderMarkdown(report);
  assert.match(md, /^\| self-claim\.json \| 99 \| 1\/1 MATCH \| UNVERIFIED \| /m);
  assert.doesNotMatch(md, /MET/);
  assert.doesNotMatch(JSON.stringify(report), /MET/);
  assert.equal(rec.label === 'MET', false);
});

test('6. CLI is read-only and never executes recorded commands', (t) => {
  const sentinel = join(tmpdir(), `q542-sentinel-${process.pid}-${Date.now()}-cli`);
  const schemaBytes = 'provider schema\n';
  const pinBytes = 'clinic pin\n';
  const f = fixture(t, {
    files: {
      clinic: { 'pinned/p.txt': pinBytes },
      repos: { 'provider-services': { 'apps/schema.prisma': schemaBytes } },
    },
    records: {
      'readonly.json': {
        criterion: 1,
        inputs: {
          'clinic-pinned': { file: 'pinned/p.txt', sha256: sha(pinBytes) },
          'provider-services': { file: 'apps/schema.prisma', sha256: sha(schemaBytes) },
        },
        command: `touch '${sentinel}'\nnode scripts/also-not-run.mjs`,
      },
    },
  });
  const before = snapshotTree(f.root);
  const run = spawnSync(process.execPath, [
    SCRIPT,
    '--evidence-dir', f.evidenceDir,
    '--repo', `clinic=${f.clinic}`,
    '--repo', `provider-services=${f.roots['provider-services']}`,
  ], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, '');
  assert.match(run.stdout, /^\| readonly\.json \| 1 \| 2\/2 MATCH \| UNVERIFIED \| /m);
  assert.ok(run.stdout.includes("touch '") || run.stdout.includes('touch &'));
  assert.ok(run.stdout.includes('node scripts/also-not-run.mjs'));
  assert.equal(existsSync(sentinel), false, 'recorded command must not be executed by the CLI');
  assert.deepEqual(snapshotTree(f.root), before, 'the report must not modify, add or delete any file');
});

test('7. command extraction keeps every recorded line, escapes table pipes, and marks records with no command', (t) => {
  assert.deepEqual(extractCommands({
    command: 'cmd one --a\ncmd two --b | tee out\n\n',
    meta: { command: ['meta one', 'meta two\nmeta three'] },
    commands: ['array one'],
    other: { command: 'nested cmd' },
  }), [
    'cmd one --a',
    'cmd two --b | tee out',
    'meta one',
    'meta two',
    'meta three',
    'array one',
    'nested cmd',
  ]);
  const f = fixture(t, {
    files: { clinic: { 'pinned/a.txt': 'a\n' } },
    records: {
      'with-command.json': {
        criterion: 2,
        inputs: { 'clinic-pinned': { file: 'pinned/a.txt', sha256: sha('a\n') } },
        command: 'cmd two --b | tee out',
      },
      'without-command.json': { criterion: 3 },
    },
  });
  const report = auditEvidence({ evidenceDir: f.evidenceDir, roots: f.roots });
  const md = renderMarkdown(report);
  assert.ok(md.includes('cmd two --b \\| tee out'), 'pipe must be escaped inside the Markdown table cell');
  assert.match(md, /^\| without-command\.json \| 3 \| NO_PINS \| UNVERIFIED \| — \(none recorded\) \|$/m);
  assert.equal(report.records[1].commands.length, 0);
  assert.equal(report.records[1].label, 'UNVERIFIED');
});

test('8. malformed JSON is surfaced as an invalid record without crashing; valid records are still checked', (t) => {
  const bytes = 'ok\n';
  const f = fixture(t, {
    files: { clinic: { 'pinned/a.txt': bytes } },
    records: {
      'bad.json': '{ "criterion": 4, ',
      'good.json': {
        criterion: 4,
        inputs: { 'clinic-pinned': { file: 'pinned/a.txt', sha256: sha(bytes) } },
        command: 'node scripts/not-run.mjs',
      },
    },
  });
  const report = auditEvidence({ evidenceDir: f.evidenceDir, roots: f.roots });
  assert.deepEqual(report.records.map((r) => r.record), ['bad.json', 'good.json']);
  const bad = report.records[0];
  assert.equal(bad.parseError, 'INVALID_JSON');
  assert.equal(bad.label, 'UNVERIFIED');
  assert.deepEqual(bad.pins, []);
  assert.equal(bad.pinSummary, 'UNCHECKED (INVALID_RECORD)');
  assert.equal(report.records[1].label, 'UNVERIFIED');
  assert.equal(report.records[1].pinSummary, '1/1 MATCH');
  const md = renderMarkdown(report);
  assert.match(md, /^\| bad\.json \| — \| UNCHECKED \(INVALID_RECORD\) \| UNVERIFIED \| /m);
  assert.match(md, /^\| good\.json \| 4 \| 1\/1 MATCH \| UNVERIFIED \| /m);
  const cap = capture();
  const code = main(['--evidence-dir', f.evidenceDir, '--repo', `clinic=${f.clinic}`], cap.io);
  assert.equal(code, 0);
  assert.ok(cap.out.join('').includes('INVALID_RECORD'));
  assert.equal(cap.err.join(''), '');
});

test('9. path escapes, absolute paths and malformed sha256 values are refused without hashing outside the repo', (t) => {
  const outside = 'outside secret bytes\n';
  const inside = 'inside bytes\n';
  const f = fixture(t, {
    files: { clinic: { 'pinned/a.txt': inside } },
    records: {
      'unsafe.json': {
        criterion: 4,
        inputs: {
          'clinic-escape': { file: '../outside.txt', sha256: sha(outside) },
          'clinic-bad-sha': { file: 'pinned/a.txt', sha256: 'NOT-A-HEX-SHA' },
          'clinic-absolute': { file: '/etc/hosts', sha256: sha('hosts\n') },
          'clinic-ok': { file: 'pinned/a.txt', sha256: sha(inside) },
        },
        command: 'node scripts/not-run.mjs',
      },
    },
  });
  writeFileSync(join(f.root, 'outside.txt'), outside);
  const report = auditEvidence({ evidenceDir: f.evidenceDir, roots: f.roots });
  const rec = report.records[0];
  assert.deepEqual(rec.pins.map((p) => [p.input, p.status, p.actualSha256]), [
    ['inputs.clinic-escape', 'INVALID_PATH', null],
    ['inputs.clinic-bad-sha', 'INVALID_SHA256', null],
    ['inputs.clinic-absolute', 'INVALID_PATH', null],
    ['inputs.clinic-ok', 'MATCH', sha(inside)],
  ]);
  assert.equal(rec.label, 'UNVERIFIED');
  assert.equal(rec.pinSummary, '1/4 MATCH · INVALID_PATH 2 · INVALID_SHA256 1');
  assert.equal(rec.pins[0].actualSha256, null);
  assert.equal(
    JSON.stringify(report).includes(`"actualSha256":"${sha(outside)}"`),
    false,
    'outside file bytes must never be hashed into the report as an observed value',
  );
});

test('10. usage errors return exit code 2 and print nothing to stdout', (t) => {
  const f = fixture(t, {});
  const cases = [
    ['--unknown'],
    ['--evidence-dir', join(f.root, 'no-such-evidence-dir')],
    ['--repo', 'no-equals-sign'],
    ['--repo', 'clinic=' + join(f.root, 'no-such-repo')],
    ['--evidence-dir'],
  ];
  for (const argv of cases) {
    const cap = capture();
    const code = main(argv, cap.io);
    assert.equal(code, 2, `argv ${argv.join(' ')} must be a usage error`);
    assert.equal(cap.out.join(''), '');
    assert.ok(cap.err.join('').length > 0, `argv ${argv.join(' ')} must explain the usage error`);
  }
  const help = capture();
  assert.equal(main(['--help'], help.io), 0);
  assert.match(help.out.join(''), /usage: node scripts\/separation\/evidence-pin-staleness\.mjs/);
});

test('11. the real clinic evidence records are parsed, every command is listed, and all records stay UNVERIFIED', () => {
  const evidenceDir = join(REPO_ROOT, '_docs', 'separation', 'evidence');
  const report = auditEvidence({ evidenceDir, roots: { clinic: REPO_ROOT } });
  const byName = new Map(report.records.map((r) => [r.record, r]));
  const c4 = byName.get('c4-non-owned-accounted.json');
  const c7 = byName.get('c7-fresh-install-upgrade.json');
  assert.ok(c4, 'c4 evidence record must be present');
  assert.ok(c7, 'c7 evidence record must be present');
  for (const rec of report.records) {
    assert.equal(rec.label, 'UNVERIFIED');
    assert.equal(rec.parseError, null);
  }
  assert.equal(c4.criterion, 4);
  assert.equal(c4.commands.length, 1);
  assert.ok(c4.commands[0].includes('ah-c2-c4-independent.mjs'));
  assert.equal(c4.pinSummary, '2/4 MATCH · UNRESOLVED_REPO 2');
  assert.deepEqual(c4.pins.map((p) => [p.input, p.status]), [
    ['inputs.provider-services', 'UNRESOLVED_REPO'],
    ['inputs.backend-components', 'UNRESOLVED_REPO'],
    ['inputs.clinic-claimed-table', 'MATCH'],
    ['acceptedRecord', 'MATCH'],
  ]);
  assert.equal(c7.criterion, 7);
  assert.equal(c7.commands.length, 1);
  assert.ok(c7.commands[0].includes('prisma7 migrate deploy'));
  assert.ok(c7.commands[0].includes('migrate-diff-gate.mjs'));
  assert.equal(c7.pinSummary, '0/2 MATCH · UNRESOLVED_REPO 2');
  const md = renderMarkdown(report);
  assert.doesNotMatch(md, /MET/);
  assert.doesNotMatch(JSON.stringify(report), /MET/);
  assert.match(md, /^\| c4-non-owned-accounted\.json \| 4 \| 2\/4 MATCH · UNRESOLVED_REPO 2 \| UNVERIFIED \| /m);
  assert.match(md, /^\| c7-fresh-install-upgrade\.json \| 7 \| 0\/2 MATCH · UNRESOLVED_REPO 2 \| UNVERIFIED \| /m);
});

test('12. the committed docs table lists the real records with checked pins, commands and UNVERIFIED labels', () => {
  const md = readFileSync(DOCS_PAGE, 'utf8');
  assert.match(md, /^# Evidence-pin staleness report$/m);
  assert.match(md, /^\| Record \| Criterion \| Pin checks \| Label \| Recorded command lines \(not re-run\) \|$/m);
  assert.match(md, /^\| c4-non-owned-accounted\.json \| 4 \| 4\/4 MATCH \| UNVERIFIED \| /m);
  assert.match(md, /^\| c7-fresh-install-upgrade\.json \| 7 \| 2\/2 MATCH \| UNVERIFIED \| /m);
  assert.match(md, /\| inputs\.provider-services \| provider-services \| apps\/api\/prisma\/schema\.prisma \| `ebe0d0c68623944da90fccdc0edbf42b688a3dd5d89f1cc6fd800a4381e01aef` \| `ebe0d0c68623944da90fccdc0edbf42b688a3dd5d89f1cc6fd800a4381e01aef` \| MATCH \|/);
  assert.match(md, /\| acceptedRecord \| clinic \| _docs\/agent-mailbox\/20261228T1730Z-claude-coordinator-to-cursor-kimi-deepseek-ANSWER-ah-c2-criterion-4-record-accepted\.md \|/);
  assert.ok(md.includes('ah-c2-c4-independent.mjs'));
  assert.ok(md.includes('prisma7 migrate deploy'));
  assert.ok(md.includes('migrate-diff-gate.mjs'));
  assert.doesNotMatch(md, /MET/);
  assert.equal(md.includes('| MET |'), false);
});
