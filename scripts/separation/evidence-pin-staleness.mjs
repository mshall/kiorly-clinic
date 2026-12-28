#!/usr/bin/env node
// Q-542 evidence-pin staleness report (read-only, inert, tooling and docs only; no apply, no real data, no LIVE).
//
// What it does
//  - Reads every `*.json` record directly under `_docs/separation/evidence/` (or `--evidence-dir`).
//  - Treats every object in a record that carries both `file` and `sha256` as a PIN (for current records: each `inputs.*`
//    entry and `c4`'s `acceptedRecord`). For each pin it recomputes SHA-256 and reports MATCH, MISMATCH, MISSING, etc.
//  - Lists every recorded command line found under a `command` / `commands` key in the record (top-level or nested, for
//    example `meta.command`). Lines are listed verbatim (trimmed); none is executed.
//  - Labels EVERY record `UNVERIFIED`. This script never re-runs a recorded command and never assigns a verdict. A pin
//    MATCH only says the pinned bytes equal the recorded sha256; the recorded measurement is still not re-verified.
//    There is deliberately no code path that assigns any other record label, whatever the record JSON claims about itself.
//
// Repository resolution for a pin (no absolute paths leak into the report)
//  1. An explicit `repo` property on the pin object, if present, is authoritative.
//  2. Otherwise the input key's last path segment is matched against supplied repo names and against repo names named in
//     any record's `shaSet` (for example `inputs.provider-services`, `inputs.clinic-claimed-table`).
//  3. Otherwise the pinned relative file is searched for in every supplied repo root: exactly one candidate resolves it,
//     two or more are AMBIGUOUS_REPO and none is UNRESOLVED_REPO. A repo named by rule 1 or 2 that was not supplied is
//     also UNRESOLVED_REPO, never silently searched elsewhere.
//  A repo is "identified" only when supplied via `--repo name=dir` (the clinic repo is supplied by default and can be
//  overridden with `--repo clinic=dir`). A supplied repo with the pinned file absent yields MISSING.
//  Pinned paths must stay inside the owning repo root: `..` escapes and absolute paths are INVALID_PATH and their bytes
//  are never read or hashed.
//
// Read-only guarantee: this module imports only read-side `node:fs` functions, `node:crypto`, `node:path` and
// `node:url`. It has no write, delete, spawn, child-process or network code. It never edits the evidence records, the
// manifest, the verifier or any queue/mailbox file.
//
// Usage: node scripts/separation/evidence-pin-staleness.mjs [--evidence-dir dir] [--repo name=dir]... [--help]
//   Default evidence dir: <clinic-root>/_docs/separation/evidence. Repeat --repo for sibling repo checkouts.
//   The Markdown report is printed to stdout; it contains no clock and no absolute paths, so the same records and repo
//   bytes give the same output. To refresh the committed docs table, redirect stdout to the docs page:
//     node scripts/separation/evidence-pin-staleness.mjs --repo provider-services=... --repo backend-components=... \
//       --repo marketplace=... > _docs/separation/EVIDENCE_PIN_STALENESS_2026-12-28.md
// Exit: 0 report printed (including when pins mismatch/missing; read the report), 2 usage error / unreadable evidence dir.
import {
  existsSync, readFileSync, readdirSync, realpathSync, statSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import {
  dirname, isAbsolute, join, relative, resolve,
} from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'kiorly-evidence-pin-staleness/1';
export const TOOL = 'evidence-pin-staleness/1.0.0';
export const LABEL = 'UNVERIFIED';
const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(HERE, '..', '..');
const HEX64 = /^[0-9a-f]{64}$/;
const REPO_NAME = /^[a-z0-9][a-z0-9-]*$/;
const USAGE = 'usage: node scripts/separation/evidence-pin-staleness.mjs [--evidence-dir dir] [--repo name=dir]... [--help]\n';
// Fixed display order for non-MATCH pin statuses in the per-record summary.
const STATUS_ORDER = [
  'MATCH', 'MISMATCH', 'MISSING', 'AMBIGUOUS_REPO', 'UNRESOLVED_REPO', 'INVALID_PATH', 'INVALID_SHA256', 'UNREADABLE',
];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * Find every pinned object (`file` + `sha256`) in a record, in document order.
 * Returns [{ input, file, expectedSha256, repo }] without reading any file.
 */
export function extractPins(record) {
  const pins = [];
  const visit = (value, label) => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, label ? `${label}[${index}]` : `[${index}]`));
      return;
    }
    if (!isObj(value)) return;
    if (typeof value.file === 'string' && hasOwn(value, 'sha256')) {
      pins.push({
        input: label || '(record root)',
        file: value.file,
        expectedSha256: value.sha256,
        repo: typeof value.repo === 'string' && value.repo.length > 0 ? value.repo : null,
      });
      return;
    }
    for (const [key, child] of Object.entries(value)) visit(child, label ? `${label}.${key}` : key);
  };
  if (isObj(record)) visit(record, '');
  return pins;
}

/**
 * Collect recorded command lines under `command` / `commands` keys, in document order. A string is split into lines,
 * arrays of strings are flattened line by line, other containers are walked. Identical lines are listed once.
 */
export function extractCommands(record) {
  const lines = [];
  const seen = new Set();
  const add = (text) => {
    for (const raw of String(text).split(/\r?\n/)) {
      const line = raw.trim();
      if (line && !seen.has(line)) {
        seen.add(line);
        lines.push(line);
      }
    }
  };
  const visit = (value) => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (!isObj(value)) return;
    for (const [key, child] of Object.entries(value)) {
      if (key === 'command' || key === 'commands') {
        if (typeof child === 'string') add(child);
        else if (Array.isArray(child)) {
          for (const item of child) {
            if (typeof item === 'string') add(item);
            else visit(item);
          }
        } else if (isObj(child)) visit(child);
      } else {
        visit(child);
      }
    }
  };
  visit(record);
  return lines;
}

/** Summary cell for a pin list: "n/n MATCH" when all match, otherwise e.g. "2/4 MATCH · MISSING 2". */
export function summarizePins(pins) {
  const pinCounts = {};
  for (const pin of pins) pinCounts[pin.status] = (pinCounts[pin.status] ?? 0) + 1;
  if (pins.length === 0) return { pinCounts, pinSummary: 'NO_PINS' };
  const total = pins.length;
  if ((pinCounts.MATCH ?? 0) === total) return { pinCounts, pinSummary: `${total}/${total} MATCH` };
  const rest = STATUS_ORDER.filter((s) => s !== 'MATCH' && pinCounts[s] > 0).map((s) => `${s} ${pinCounts[s]}`);
  return { pinCounts, pinSummary: [`${pinCounts.MATCH ?? 0}/${total} MATCH`, ...rest].join(' · ') };
}

function collectKnownRepos(parsedRecords) {
  const known = new Set();
  for (const record of parsedRecords) {
    if (isObj(record?.shaSet)) {
      for (const repo of Object.keys(record.shaSet)) known.add(repo);
    }
  }
  return known;
}

function repoHint(pin, roots, knownRepos) {
  if (pin.repo) return { repo: pin.repo, explicit: true };
  const key = String(pin.input).split('.').pop() ?? '';
  const names = [...new Set([...Object.keys(roots), ...knownRepos])].sort((a, b) => b.length - a.length);
  for (const name of names) {
    if (key === name || key.startsWith(`${name}-`)) return { repo: name, explicit: false };
  }
  return null;
}

function isSafeRelative(file) {
  return typeof file === 'string' && file.length > 0 && !file.includes('\0') && !isAbsolute(file);
}

function within(root, target) {
  const rel = relative(root, target);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function isFile(path) {
  try { return statSync(path).isFile(); } catch { return false; }
}

/** Resolve and hash one extracted pin. Never follows a path outside a supplied repo root. */
function checkPin(pin, roots, knownRepos) {
  const expected = pin.expectedSha256;
  const base = {
    input: pin.input,
    file: pin.file,
    expectedSha256: expected,
    repo: null,
    actualSha256: null,
    status: 'UNRESOLVED_REPO',
  };
  const hint = repoHint(pin, roots, knownRepos);
  if (!isSafeRelative(pin.file)) return { ...base, repo: hint?.repo ?? null, status: 'INVALID_PATH' };
  if (typeof expected !== 'string' || !HEX64.test(expected)) return { ...base, repo: hint?.repo ?? null, status: 'INVALID_SHA256' };

  let repo = null;
  let target = null;
  if (hint) {
    if (!hasOwn(roots, hint.repo)) {
      return { ...base, repo: hint.repo, status: 'UNRESOLVED_REPO' };
    }
    const root = roots[hint.repo];
    const candidate = resolve(root, pin.file);
    if (!within(root, candidate)) return { ...base, repo: hint.repo, status: 'INVALID_PATH' };
    repo = hint.repo;
    target = candidate;
  } else {
    const candidates = [];
    for (const [name, root] of Object.entries(roots).sort(([a], [b]) => a.localeCompare(b))) {
      const candidate = resolve(root, pin.file);
      if (within(root, candidate) && isFile(candidate)) candidates.push({ name, root, candidate });
    }
    if (candidates.length === 0) return { ...base, status: 'UNRESOLVED_REPO' };
    if (candidates.length > 1) {
      return { ...base, status: 'AMBIGUOUS_REPO', detail: `candidates: ${candidates.map((c) => c.name).join(', ')}` };
    }
    ({ name: repo, candidate: target } = candidates[0]);
  }

  if (!isFile(target)) return { ...base, repo, status: 'MISSING' };
  let bytes;
  try { bytes = readFileSync(target); } catch { return { ...base, repo, status: 'UNREADABLE' }; }
  const actual = sha256Hex(bytes);
  return {
    ...base,
    repo,
    actualSha256: actual,
    status: actual === expected ? 'MATCH' : 'MISMATCH',
  };
}

function validCriterion(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^(?:C)?\d+$/i.test(value)) return value;
  return null;
}

/**
 * Audit every `*.json` record in evidenceDir. Synchronous and read-only.
 * roots: map of repo name -> directory (default caller supplies at least `clinic`).
 * Returns { schema, tool, commandsReran: false, labelPolicy, records }.
 */
export function auditEvidence({ evidenceDir, roots }) {
  const normalizedRoots = {};
  for (const [name, dir] of Object.entries(roots ?? {})) normalizedRoots[name] = resolve(dir);

  const names = readdirSync(evidenceDir)
    .filter((name) => name.endsWith('.json') && isFile(join(evidenceDir, name)))
    .sort();

  const parsed = [];
  for (const name of names) {
    const full = join(evidenceDir, name);
    try {
      const record = JSON.parse(readFileSync(full, 'utf8'));
      parsed.push({ name, record: isObj(record) ? record : null, error: isObj(record) ? null : 'INVALID_RECORD' });
    } catch (error) {
      parsed.push({
        name,
        record: null,
        error: error instanceof SyntaxError ? 'INVALID_JSON' : 'UNREADABLE_RECORD',
      });
    }
  }

  const knownRepos = collectKnownRepos(parsed.map((p) => p.record));
  const records = parsed.map(({ name, record, error }) => {
    if (error) {
      return {
        record: name,
        criterion: null,
        pins: [],
        pinCounts: {},
        pinSummary: 'UNCHECKED (INVALID_RECORD)',
        commands: [],
        label: LABEL,
        parseError: error,
      };
    }
    const pins = extractPins(record).map((pin) => checkPin(pin, normalizedRoots, knownRepos));
    const { pinCounts, pinSummary } = summarizePins(pins);
    return {
      record: name,
      criterion: validCriterion(record.criterion),
      pins,
      pinCounts,
      pinSummary,
      commands: extractCommands(record),
      label: LABEL,
      parseError: null,
    };
  });

  return {
    schema: SCHEMA,
    tool: TOOL,
    commandsReran: false,
    labelPolicy: 'Every record is labelled UNVERIFIED: recorded commands are listed, never re-run, and pin status is a file-hash check only.',
    records,
  };
}

const plain = (value) => String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const code = (value) => `\`${plain(value)}\``;
const shown = (value) => (typeof value === 'string' && value.length > 0 ? value : '—');

/** Deterministic Markdown report (no clock, no absolute paths). */
export function renderMarkdown(report) {
  const lines = [];
  lines.push('# Evidence-pin staleness report');
  lines.push('');
  lines.push('Read-only report for `_docs/separation/evidence/*.json`. For every record it recomputes the SHA-256 of each pinned file (an object carrying `file` and `sha256`, such as each `inputs.*` entry or `acceptedRecord`) and lists the recorded command lines.');
  lines.push('');
  lines.push('No recorded command is re-run by this report. Every record is therefore labelled `UNVERIFIED`: a `MATCH` pin only says the pinned bytes still equal the recorded hash, not that the recorded result still holds.');
  lines.push('');
  lines.push('## Records');
  lines.push('');
  lines.push('| Record | Criterion | Pin checks | Label | Recorded command lines (not re-run) |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const rec of report.records) {
    const criterion = rec.criterion === null ? '—' : plain(rec.criterion);
    const commands = rec.commands.length > 0 ? rec.commands.map(code).join('<br>') : '— (none recorded)';
    lines.push(`| ${plain(rec.record)} | ${criterion} | ${plain(rec.pinSummary)} | ${rec.label} | ${commands} |`);
  }
  lines.push('');
  lines.push('## Pin checks');
  lines.push('');
  const withPins = report.records.filter((rec) => rec.pins.length > 0);
  if (withPins.length === 0) {
    lines.push('No pinned files found.');
  } else {
    lines.push('| Record | Input | Repo | Pinned file | Expected sha256 | Observed sha256 | Status |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    for (const rec of withPins) {
      for (const pin of rec.pins) {
        const status = pin.detail ? `${pin.status} (${pin.detail})` : pin.status;
        lines.push(`| ${plain(rec.record)} | ${plain(pin.input)} | ${plain(shown(pin.repo))} | ${plain(pin.file)} | ${code(shown(pin.expectedSha256))} | ${pin.actualSha256 ? code(pin.actualSha256) : '—'} | ${plain(status)} |`);
      }
    }
  }
  lines.push('');
  lines.push('## Status key');
  lines.push('');
  lines.push('- `MATCH`: the recomputed SHA-256 of the pinned file equals the recorded `sha256`.');
  lines.push('- `MISMATCH`: the file exists and its recomputed SHA-256 differs from the recorded `sha256`.');
  lines.push('- `MISSING`: the owning repo is known and supplied, but the pinned file is absent.');
  lines.push('- `UNRESOLVED_REPO`: the owning repo is not supplied, or no supplied repo contains the unpinned-by-name file.');
  lines.push('- `AMBIGUOUS_REPO`: the same relative file exists in more than one supplied repo and no repo could be named.');
  lines.push('- `INVALID_PATH`, `INVALID_SHA256`, `UNREADABLE`: the pin cannot be checked safely; the path is outside its repo or absolute, the recorded hash is not 64 lowercase hex, or the file cannot be read.');
  lines.push('- `UNCHECKED (INVALID_RECORD)`: the evidence file is not valid JSON or not a JSON object.');
  lines.push('');
  lines.push('## Label');
  lines.push('');
  lines.push('`UNVERIFIED` on every record: this script hashes pinned files and prints recorded command lines only. It executes none of those commands and gives no verdict. A record\'s own `kind`, `overallResult`, `label` or `notes` fields cannot change the label.');
  return `${lines.join('\n')}\n`;
}

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  let evidenceDir = null;
  const repoSpecs = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { io.out(USAGE); return 0; }
    if (arg === '--evidence-dir') {
      if (evidenceDir !== null) { io.err('usage error: --evidence-dir is given more than once\n'); return 2; }
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) { io.err('usage error: --evidence-dir needs a directory\n'); return 2; }
      evidenceDir = value;
      i += 1;
    } else if (arg === '--repo') {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) { io.err('usage error: --repo needs name=dir\n'); return 2; }
      repoSpecs.push(value);
      i += 1;
    } else {
      io.err(`usage error: unknown argument ${arg}\n${USAGE}`);
      return 2;
    }
  }

  const roots = { clinic: DEFAULT_REPO_ROOT };
  const named = new Set();
  for (const spec of repoSpecs) {
    const at = spec.indexOf('=');
    if (at <= 0 || at === spec.length - 1) { io.err('usage error: --repo needs name=dir\n'); return 2; }
    const name = spec.slice(0, at);
    const dir = resolve(spec.slice(at + 1));
    if (!REPO_NAME.test(name)) { io.err(`usage error: --repo name ${name} must be lowercase letters, digits or hyphens\n`); return 2; }
    if (named.has(name)) { io.err(`usage error: --repo ${name} is given more than once\n`); return 2; }
    let stat;
    try { stat = statSync(dir); } catch { io.err(`usage error: --repo ${name} directory does not exist\n`); return 2; }
    if (!stat.isDirectory()) { io.err(`usage error: --repo ${name} is not a directory\n`); return 2; }
    named.add(name);
    roots[name] = dir;
  }

  const dirToRead = evidenceDir !== null ? resolve(evidenceDir) : join(roots.clinic, '_docs', 'separation', 'evidence');
  let dirStat;
  try { dirStat = statSync(dirToRead); } catch { io.err('usage error: evidence directory is missing or unreadable\n'); return 2; }
  if (!dirStat.isDirectory()) { io.err('usage error: evidence directory is not a directory\n'); return 2; }

  let report;
  try {
    report = auditEvidence({ evidenceDir: dirToRead, roots });
  } catch (error) {
    io.err(`error: cannot read evidence directory (${error.code ?? 'error'})\n`);
    return 2;
  }
  io.out(renderMarkdown(report));
  return 0;
}

// Realpaths on both sides: Node resolves symlinks in import.meta.url but not necessarily in process.argv[1].
function isEntrypoint() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return null; }
}
const entry = isEntrypoint();
if (entry === null) { process.stderr.write('refused: the invoked script path cannot be resolved; the report did not run\n'); process.exitCode = 2; }
else if (entry) process.exitCode = main();
