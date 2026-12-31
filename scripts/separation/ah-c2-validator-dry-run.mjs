#!/usr/bin/env node
// Q-496: dry run of the AH-C2 evidence-record validator (`ah-c2-evidence-record.mjs check`) against SYNTHETIC C5 and C8
// records whose command strings are extracted byte-for-byte from the window runbooks at run time. MEASURED-SCRATCH only:
// every output line starts with SCRATCH, nothing here is evidence, no criterion is ever MET, nothing is registered.
//
// Offline: no network, no AWS, no database. Writes only inside a fresh temp dir (manifest copy plus records), which is
// removed at the end unless --keep. A temp root inside the repository is refused before any write (SCRATCH_GUARD).
// The validator never compares `command` with anything, so the harness pins it itself: a record line that is not the
// runbook text byte for byte is refused as COMMAND_NOT_IN_RUNBOOK <step id>.
//
// Usage: node ah-c2-validator-dry-run.mjs [--c5 runbook.md] [--c8 runbook.md] [--manifest path] [--tmp-root dir] [--keep] [--json]
// Exit: 0 every case behaved as expected, 1 a case did not, 2 guard, usage or runbook parse refusal.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const SEP_DOCS = join(REPO_ROOT, '_docs', 'separation');
export const VALIDATOR = join(HERE, 'ah-c2-evidence-record.mjs');
export const DEFAULTS = Object.freeze({
  c5: join(SEP_DOCS, 'C5_WINDOW_RUNBOOK_2026-12-28.md'),
  c8: join(SEP_DOCS, 'C8_WINDOW_RUNBOOK_2026-12-28.md'),
  manifest: join(SEP_DOCS, 'ah-c2-manifest.json'),
});
export const NOW = '2026-12-28T13:00:00Z';
const EXECUTED_AT = '2026-12-28T12:00:00Z';
const VALID_UNTIL = '2026-12-31T12:00:00Z';
const NOTES = 'SCRATCH synthetic record built by the Q-496 validator dry-run; never evidence; not registered';

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const parseError = (doc, msg) => new Error(`RUNBOOK_PARSE ${doc} ${msg}`);

function section(text, num) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${num}.`));
  if (start < 0) return null;
  const rel = lines.slice(start + 1).findIndex((l) => l.startsWith('## '));
  return lines.slice(start + 1, rel < 0 ? undefined : start + 1 + rel);
}

// Pipes inside backtick spans or escaped as \| do not split a markdown table cell.
function cells(row) {
  const out = [];
  let cur = '';
  let tick = false;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '\\' && row[i + 1] === '|') { cur += '\\|'; i++; continue; }
    if (ch === '`') tick = !tick;
    if (ch === '|' && !tick) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.slice(1, -1).map((c) => c.replace(/^ /, '').replace(/ $/, ''));
}

export function extractC5Steps(text) {
  const body = section(text, 4);
  if (!body) throw parseError('C5', 'no section 4');
  const steps = [];
  let part = null;
  for (const line of body) {
    const p = /^Part ([A-Z])\b/.exec(line);
    if (p) { part = p[1]; continue; }
    const m = /^\| (\d+) \| /.exec(line);
    if (!m) continue;
    if (!part) throw parseError('C5', `step ${m[1]} is not under a Part heading`);
    const [num, command] = cells(line);
    if (!command) throw parseError('C5', `step ${num} has no command cell`);
    steps.push({ id: `C5-${part}${num}`, step: Number(num), part, command });
  }
  if (steps.length === 0) throw parseError('C5', 'no step table in section 4');
  return steps;
}

export function extractC8Steps(text) {
  const body = section(text, 4);
  if (!body) throw parseError('C8', 'no section 4');
  const open = body.findIndex((l) => l.startsWith('```'));
  const close = open < 0 ? -1 : body.findIndex((l, i) => i > open && l.startsWith('```'));
  if (open < 0 || close < 0) throw parseError('C8', 'no command block in section 4');
  const steps = [];
  for (const line of body.slice(open + 1, close)) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    const sub = /provider-group-sync\.mjs (verify|orphans)\b/.exec(line);
    const group = /--group (\S+)/.exec(line);
    if (!sub || !group) throw parseError('C8', `unrecognised command line ${steps.length + 1}`);
    steps.push({ id: `C8-L${steps.length + 1}`, subcommand: sub[1], group: group[1], command: line });
  }
  if (steps.length === 0) throw parseError('C8', 'empty command block in section 4');
  return steps;
}

export function extractC5Expected(text) {
  const body = section(text, 5);
  const m = body ? /for example `([^`]+)`/.exec(body.join('\n')) : null;
  if (!m) throw parseError('C5', 'no canonical expected line in section 5');
  return m[1];
}

export function parseMetricLine(line) {
  const out = {};
  for (const pair of line.split(' ')) {
    const m = /^([a-z][a-z0-9_]*)=(-?\d+)$/.exec(pair);
    if (!m) throw parseError('C5', `canonical expected line is not metric=integer pairs: ${JSON.stringify(pair)}`);
    out[m[1]] = Number(m[2]);
  }
  return out;
}

function baseRecord(criterion, manifest, command, expected, measured) {
  const row = manifest.rows.find((r) => r.id === criterion);
  const shaSet = {};
  // Q-1057: follow the manifest state: the fixed candidate SHAs once H0 registered the heads; synthetic values while null.
  row.applicableRepos.forEach((repo, i) => { shaSet[repo] = manifest.candidate?.repos?.[repo]?.sha ?? (i + 1).toString(16).padStart(40, '0'); });
  return {
    criterion, kind: 'MEASURED', environment: 'TEST', command, expected, actual: expected, skipped: 0, measured, shaSet,
    executedAtUtc: EXECUTED_AT, validUntilUtc: VALID_UNTIL, mockOnly: false, runId: `q496-scratch-c${criterion}`, notes: NOTES,
  };
}

export function buildC5Record({ steps, expected, manifest }) {
  return baseRecord(5, manifest, steps.map((s) => s.command).join('\n'), expected, parseMetricLine(expected));
}

export function buildC8Record({ steps, manifest }) {
  const row = manifest.rows.find((r) => r.id === 8);
  const thresholds = row.threshold.checks.map((c) => `${c.metric}=${c.value}`).join(' ');
  const perLine = steps.map((s) => `${s.id} ${s.subcommand} ${s.group} exit=0 status=${s.subcommand === 'verify' ? 'VERIFIED' : 'CLEAN'}`);
  const expected = [...perLine, thresholds].join('; ');
  const measured = Object.fromEntries(row.threshold.checks.map((c) => [c.metric, c.value]));
  measured.verify_runs = steps.filter((s) => s.subcommand === 'verify').length;
  measured.orphan_runs = steps.filter((s) => s.subcommand === 'orphans').length;
  return baseRecord(8, manifest, steps.map((s) => s.command).join('\n'), expected, measured);
}

// A missing or non-string command is the validator's refusal, not a drift.
export function commandDrift(record, steps) {
  if (typeof record.command !== 'string') return [];
  const lines = record.command.split('\n');
  const out = [];
  for (let i = 0; i < Math.max(lines.length, steps.length); i++) {
    if (lines[i] !== steps[i]?.command) out.push(`COMMAND_NOT_IN_RUNBOOK ${steps[i]?.id ?? `extra-line-${i + 1}`}`);
  }
  return out;
}

// One byte changed: the last ASCII character of the string has its lowest bit flipped.
export function oneByte(s) {
  for (let i = s.length - 1; i >= 0; i--) {
    const c = s.charCodeAt(i);
    if (c > 32 && c < 127 && (c ^ 1) > 32 && (c ^ 1) < 127) return s.slice(0, i) + String.fromCharCode(c ^ 1) + s.slice(i + 1);
  }
  throw new Error('no ASCII byte to change');
}
const firstByte = (s) => String.fromCharCode(s.charCodeAt(0) ^ 1) + s.slice(1);

const ROW_ENV = (id) => `environment LOCAL not allowed by row ${id} (TEST); a TEST criterion needs TEST output`;
const LOCAL_CLASS = { evidenceClass: 'LOCAL_VERIFIED', sourceEnvironment: 'SYNTHETIC', executionEnvironment: 'LOCAL_LOOPBACK', snapshotId: null, snapshotSha256: null, schemaVersions: { platform: 'scratch-1' }, migrationVersions: { platform: 'scratch-1' } };

export function buildCases({ c5Steps, c5Expected, c8Steps, manifest }) {
  const c5 = buildC5Record({ steps: c5Steps, expected: c5Expected, manifest });
  const c8 = buildC8Record({ steps: c8Steps, manifest });
  const mk = (id, base, steps, mutate, expect, place = 'manifest-dir') => {
    const record = structuredClone(base);
    mutate(record);
    return { id, criterion: base.criterion, record, steps, place, expect: { exit: 0, refusals: [], harness: [], ...expect } };
  };
  const refuse = (...refusals) => ({ exit: 2, refusals });
  return [
    mk('P-C5', c5, c5Steps, () => {}, {}),
    mk('P-C8', c8, c8Steps, () => {}, {}),
    mk('N-C5-actual-one-byte', c5, c5Steps, (r) => { r.actual = oneByte(r.actual); }, refuse('actual differs from expected')),
    mk('N-C8-actual-one-byte', c8, c8Steps, (r) => { r.actual = oneByte(r.actual); }, refuse('actual differs from expected')),
    mk('N-C5-command-one-byte', c5, c5Steps, (r) => { r.command = firstByte(r.command); }, { harness: [`COMMAND_NOT_IN_RUNBOOK ${c5Steps[0].id}`] }),
    mk('N-C8-command-one-byte', c8, c8Steps, (r) => { r.command = firstByte(r.command); }, { harness: [`COMMAND_NOT_IN_RUNBOOK ${c8Steps[0].id}`] }),
    mk('N-C5-unknown-key', c5, c5Steps, (r) => { r.scratchLabel = 'SCRATCH'; }, refuse('unknown key "scratchLabel"')),
    mk('N-C5-criterion-15', c5, c5Steps, (r) => { r.criterion = 15; }, refuse('criterion must be an integer 1..14 (criterion 15 is never evidenced here, only the founder signs)')),
    mk('N-C8-as-criterion-5', c8, c8Steps, (r) => { r.criterion = 5; },
      refuse(...manifest.rows.find((x) => x.id === 5).threshold.checks.map((c) => `row 5 metric ${c.metric} missing from measured`))),
    mk('N-C8-missing-command', c8, c8Steps, (r) => { delete r.command; }, refuse('missing key "command"', 'command must be a non-empty string')),
    mk('N-C5-environment-local', c5, c5Steps, (r) => { r.environment = 'LOCAL'; }, refuse(ROW_ENV(5))),
    mk('N-C8-environment-local', c8, c8Steps, (r) => { r.environment = 'LOCAL'; }, refuse(ROW_ENV(8))),
    mk('N-C5-class-local-verified', c5, c5Steps, (r) => { Object.assign(r, LOCAL_CLASS, { environment: 'LOCAL' }); },
      refuse(ROW_ENV(5), 'evidenceClass LOCAL_VERIFIED is never criterion evidence (rehearsal and tool tests only)')),
    mk('N-C8-kind-fixture-tested', c8, c8Steps, (r) => { r.kind = 'FIXTURE_TESTED'; }, refuse('kind FIXTURE_TESTED not accepted by row 8 (needs MEASURED)')),
    mk('N-C5-outside-manifest-dir', c5, c5Steps, () => {}, refuse('record path must be relative and inside the manifest directory'), 'outside'),
  ];
}

const inside = (child, parent) => child === parent || child.startsWith(parent.endsWith(sep) ? parent : parent + sep);
export class GuardError extends Error {}

function scratchDir(tmpRoot) {
  let root;
  try { root = realpathSync(resolve(tmpRoot)); } catch { throw new GuardError(`SCRATCH_GUARD temp root ${tmpRoot} does not exist`); }
  if (!statSync(root).isDirectory()) throw new GuardError(`SCRATCH_GUARD temp root ${tmpRoot} is not a directory`);
  if (inside(root, realpathSync(REPO_ROOT))) throw new GuardError(`SCRATCH_GUARD temp root ${tmpRoot} is inside the repository; scratch output stays in a temp dir`);
  return mkdtempSync(join(root, 'q496-scratch-'));
}

const show = (p) => (inside(resolve(p), REPO_ROOT) ? relative(REPO_ROOT, resolve(p)) : p);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

export function runDryRun({ c5Path = DEFAULTS.c5, c8Path = DEFAULTS.c8, manifestPath = DEFAULTS.manifest, tmpRoot = tmpdir(), keep = false, now = NOW } = {}) {
  const c5Text = readFileSync(c5Path, 'utf8');
  const c8Text = readFileSync(c8Path, 'utf8');
  const manifestBytes = readFileSync(manifestPath);
  const manifest = JSON.parse(manifestBytes);
  const c5Steps = extractC5Steps(c5Text);
  const c5Expected = extractC5Expected(c5Text);
  const c8Steps = extractC8Steps(c8Text);
  const cases = buildCases({ c5Steps, c5Expected, c8Steps, manifest });

  const dir = scratchDir(tmpRoot);
  const write = (p, data) => {
    if (!inside(resolve(p), dir) || resolve(p) === dir) throw new GuardError(`SCRATCH_GUARD refused write outside the temp dir: ${p}`);
    writeFileSync(p, data);
  };
  const mdir = join(dir, 'manifest');
  const odir = join(dir, 'outside');
  const lines = [];
  try {
    mkdirSync(mdir);
    mkdirSync(odir);
    const mcopy = join(mdir, 'ah-c2-manifest.json');
    if (!inside(resolve(mcopy), dir)) throw new GuardError('SCRATCH_GUARD manifest copy outside the temp dir');
    copyFileSync(manifestPath, mcopy);
    const verbs = (k) => c8Steps.filter((s) => s.subcommand === k).length;
    lines.push('SCRATCH Q-496 C5/C8 evidence-record validator dry-run: MEASURED-SCRATCH, synthetic records only, never evidence, nothing registered in the manifest, no criterion MET');
    lines.push(`SCRATCH validator ${show(VALIDATOR)} check --manifest <temp copy> --now ${now}; manifest ${show(manifestPath)} sha256=${sha256(manifestBytes)}`);
    lines.push(`SCRATCH runbook C5 ${show(c5Path)} sha256=${sha256(c5Text)} steps=${c5Steps.length} (${c5Steps.map((s) => s.id).join(' ')}) commandSha256=${sha256(c5Steps.map((s) => s.command).join('\n'))}`);
    lines.push(`SCRATCH runbook C5 canonical expected (section 5): ${c5Expected}`);
    lines.push(`SCRATCH runbook C8 ${show(c8Path)} sha256=${sha256(c8Text)} lines=${c8Steps.length} verify=${verbs('verify')} orphans=${verbs('orphans')} (${c8Steps.map((s) => `${s.id}:${s.subcommand}:${s.group}`).join(' ')}) commandSha256=${sha256(c8Steps.map((s) => s.command).join('\n'))}`);
    const tpl = /verify_runs: (\d+), orphan_runs: (\d+)/.exec(section(c8Text, 5)?.join('\n') ?? '');
    if (tpl && (Number(tpl[1]) !== verbs('verify') || Number(tpl[2]) !== verbs('orphans'))) {
      lines.push(`SCRATCH finding C8 section 5 template says verify_runs=${tpl[1]} orphan_runs=${tpl[2]}; the section 4 block has verify=${verbs('verify')} orphans=${verbs('orphans')} (records here use the block counts)`);
    }
    for (const c of cases) {
      const name = c.id.startsWith('P-') ? `${c.id.slice(2).toLowerCase()}-positive.json` : `${c.id.toLowerCase()}.json`;
      const rec = join(c.place === 'outside' ? odir : mdir, name);
      write(rec, `${JSON.stringify(c.record, null, 2)}\n`);
      const r = spawnSync(process.execPath, [VALIDATOR, 'check', rec, '--manifest', mcopy, '--now', now], { encoding: 'utf8' });
      const refusals = r.stderr.split('\n').filter((l) => l.startsWith('REFUSED: ')).map((l) => l.slice('REFUSED: '.length));
      const harness = commandDrift(c.record, c.steps);
      c.observed = { exit: r.status, refusals, harness, stdout: r.stdout.trim() };
      c.pass = r.status === c.expect.exit && same(refusals, c.expect.refusals) && same(harness, c.expect.harness);
      const v = r.status === 0 ? `OK ${r.stdout.trim().split(' ').pop()}` : `REFUSED ${refusals.map((x) => JSON.stringify(x)).join(' + ')}`;
      const h = harness.length ? harness.join(' + ') : 'none';
      lines.push(`SCRATCH case ${c.id} criterion=${c.record.criterion ?? '-'} validator exit=${r.status} ${v}; harness=${h} -> ${c.pass ? 'PASS' : 'FAIL'}`);
    }
    if (!readFileSync(mcopy).equals(manifestBytes)) throw new GuardError('SCRATCH_GUARD manifest copy changed during check');
  } finally {
    if (!keep) rmSync(dir, { recursive: true, force: true });
  }
  const failed = cases.filter((c) => !c.pass).length;
  lines.push(`SCRATCH summary cases=${cases.length} pass=${cases.length - failed} fail=${failed}; ${keep ? `temp dir kept: ${dir}` : 'temp dir removed'}; label MEASURED-SCRATCH, never evidence`);
  return { ok: failed === 0, lines, cases, tmpDir: keep ? dir : null };
}

function cli(argv) {
  const usage = 'usage: ah-c2-validator-dry-run.mjs [--c5 md] [--c8 md] [--manifest json] [--tmp-root dir] [--keep] [--json]';
  const opts = {};
  let json = false;
  const keys = { '--c5': 'c5Path', '--c8': 'c8Path', '--manifest': 'manifestPath', '--tmp-root': 'tmpRoot' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--keep') opts.keep = true;
    else if (a === '--json') json = true;
    else if (keys[a] && i + 1 < argv.length && !argv[i + 1].startsWith('--')) opts[keys[a]] = argv[++i];
    else { console.error(`unknown or incomplete option ${a}; ${usage}`); return 2; }
  }
  for (const k of ['c5Path', 'c8Path', 'manifestPath']) if (opts[k] && !isAbsolute(opts[k])) opts[k] = resolve(opts[k]);
  let res;
  try { res = runDryRun(opts); } catch (e) {
    if (e instanceof GuardError || /^RUNBOOK_PARSE /.test(e.message)) { console.error(e.message); return 2; }
    throw e;
  }
  if (json) console.log(JSON.stringify({ label: 'MEASURED-SCRATCH', ok: res.ok, lines: res.lines, cases: res.cases.map(({ record, steps, ...c }) => c) }, null, 2).split('\n').map((l) => `SCRATCH ${l}`).join('\n'));
  else console.log(res.lines.join('\n'));
  return res.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(cli(process.argv.slice(2)));
