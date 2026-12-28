#!/usr/bin/env node
// AH-C2 criterion 1 converter (queue Q-371; derivation of `C1_WINDOW_RUNBOOK_2026-12-28.md` sections 2 and 5).
// Reads the pasted output of the two read-only switch-verify documents (Provider and Marketplace) and derives the two row 1 metrics,
// `services_own_database` and `distinct_databases`, into ONE new file `<out-dir>/c1-<stamp>.json`. Pure and offline: no database, no network,
// no AWS; it reads two local text files and writes at most one new file. It never edits the manifest, the gate or the verifier.
//
// The file is a derivation (`kiorly-c1-derivation/1`), deliberately NOT an `ah-c2-evidence-record/1`: it carries no shaSet, no environment and
// no execution time, so `ah-c2-evidence-record.mjs check` rejects it. The window owner copies `measured` into the record; the two independent
// verifiers recompute the same numbers from the same two outputs (their sha256 is in `sources`). It never computes a verdict.
//
// Definition (runbook section 2): Provider `platform-provider-1` -> `kiorly_provider`, Marketplace `platform-marketplace-1` -> `kiorly_marketplace`,
// platform kernel and Pay owner `platform-api-1` -> `platform` (printed by both documents). A service counts toward `services_own_database`
// only when running, healthy, on its expected database and the only one of the three on it. `distinct_databases` counts the distinct
// databases of the running services (a container that is not running contributes nothing). `platform-jobs-1` is advisory only.
//
// Fail closed (exit 1, nothing written): an empty output, a URL anywhere, a container line that is not in the exact printf format, an unknown,
// duplicate or missing container line, no `switch_verify=DONE`, or a container printed by both documents with different lines
// (CONTAINER_ROW_DIFFERS_BETWEEN_DOCUMENTS). A shared or wrong database is not a refusal: it is counted and shows as lower numbers.
//
// STAMP: `--stamp YYYYMMDDTHHMMZ` names the file; without it the stamp is the real clock. `--now` is honoured only when the environment
// variable KIORLY_C1_EVIDENCE_TEST=1 is set (tests), otherwise it is ignored with a warning. Same inputs and stamp give the same bytes.
// Usage: node scripts/separation/c1-evidence.mjs --provider provider.txt --marketplace marketplace.txt [--stamp YYYYMMDDTHHMMZ] [--out-dir dir]
// Exit: 0 derivation written (prints its sha256), 1 refused (nothing written), 2 usage (including a repeated or unknown flag), unreadable
// input or an invoked script path that cannot be resolved.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CRITERION = 1;
export const SCHEMA = 'kiorly-c1-derivation/1';
export const TOOL = 'c1-evidence/1.0.0';
export const DOCUMENTS = { provider: 'kiorly-test-provider-split-switch-verify', marketplace: 'kiorly-test-marketplace-split-switch-verify' };
export const SERVICES = [
  { service: 'provider', container: 'platform-provider-1', expectedDatabase: 'kiorly_provider', document: 'provider' },
  { service: 'marketplace', container: 'platform-marketplace-1', expectedDatabase: 'kiorly_marketplace', document: 'marketplace' },
  { service: 'platform', container: 'platform-api-1', expectedDatabase: 'platform', document: 'both' },
];
const CONTAINERS = {
  provider: ['platform-provider-1', 'platform-api-1', 'platform-jobs-1'],
  marketplace: ['platform-marketplace-1', 'platform-api-1', 'platform-jobs-1'],
};
const ADVISORY = ['platform-jobs-1'];
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUT_DIR = join(HERE, '..', '..', '_docs', 'separation', 'evidence');
const STAMP = /^\d{8}T\d{4}Z$/;
// the exact printf of both verify scripts; ` role=... database=...` only when eff_db found a DATABASE_URL in a running container
const LINE = /^container=([a-z0-9][a-z0-9_.-]*) state=([a-z]+) health=(healthy|unhealthy|starting|none) restarts=(\d+|-) started=([0-9TZ:.+-]+|-)(?: role=([A-Za-z0-9_.-]*) database=([A-Za-z0-9_.-]*))?$/;
export const sha256Hex = (b) => createHash('sha256').update(b).digest('hex');

/** Parse one document output. Returns { rows: Map<container, row>, refusals }. Messages name the document and line number, never echo the line. */
export function parseDocument(doc, text) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message: `${DOCUMENTS[doc]}: ${message}` });
  const rows = new Map();
  if (typeof text !== 'string' || text.trim() === '') { refuse('EMPTY_OUTPUT', 'output is empty'); return { rows, refusals }; }
  if (text.includes('://')) refuse('URL_IN_OUTPUT', 'output contains a URL; the documents print names only, refusing to read it');
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd());
  lines.forEach((line, i) => {
    if (!line.startsWith('container=')) return;
    const m = LINE.exec(line);
    if (!m) { refuse('MALFORMED_LINE', `line ${i + 1} is not a switch-verify container line`); return; }
    const [, container, state, health, restarts, started, role, database] = m;
    if (!CONTAINERS[doc].includes(container)) { refuse('UNEXPECTED_CONTAINER', `line ${i + 1} names container ${container}, not one this document prints`); return; }
    if (rows.has(container)) { refuse('DUPLICATE_CONTAINER_LINE', `container ${container} is printed more than once`); return; }
    if (state !== 'running' && role !== undefined) { refuse('INCONSISTENT_LINE', `line ${i + 1}: a database is printed for a container that is not running`); return; }
    rows.set(container, { line, container, state, health, restarts: restarts === '-' ? null : Number(restarts), started, role: role || null, database: database || null });
  });
  for (const c of CONTAINERS[doc]) if (!rows.has(c)) refuse('MISSING_CONTAINER_LINE', `no line for container ${c}`);
  if (!lines.includes('switch_verify=DONE')) refuse('NOT_DONE', 'no switch_verify=DONE line (truncated or failed run)');
  return { rows, refusals };
}

/** Derive the two metrics. Returns { ok: true, measured, services, advisory } or { ok: false, refusals }. Never throws on bad data. */
export function derive(providerText, marketplaceText) {
  const docs = { provider: parseDocument('provider', providerText), marketplace: parseDocument('marketplace', marketplaceText) };
  const refusals = [...docs.provider.refusals, ...docs.marketplace.refusals];
  for (const [c, a] of docs.provider.rows) {
    const b = docs.marketplace.rows.get(c);
    if (b && a.line !== b.line) refusals.push({ code: 'CONTAINER_ROW_DIFFERS_BETWEEN_DOCUMENTS', message: `container ${c} is printed differently by the two documents` });
  }
  if (refusals.length) return { ok: false, refusals };

  const rowOf = (s) => docs[s.document === 'both' ? 'provider' : s.document].rows.get(s.container);
  const active = (r) => r.state === 'running' && r.database !== null;
  const onDb = new Map();
  for (const s of SERVICES) { const r = rowOf(s); if (active(r)) onDb.set(r.database, (onDb.get(r.database) ?? 0) + 1); }
  const services = SERVICES.map((s) => {
    const r = rowOf(s);
    const reasons = [];
    if (r.state !== 'running') reasons.push('NOT_RUNNING');
    else {
      if (r.health !== 'healthy') reasons.push('NOT_HEALTHY');
      if (r.database === null) reasons.push('NO_DATABASE');
      else {
        if (r.database !== s.expectedDatabase) reasons.push('WRONG_DATABASE');
        if (onDb.get(r.database) > 1) reasons.push('SHARED_DATABASE');
      }
    }
    return {
      service: s.service, container: s.container, document: s.document,
      expectedDatabase: s.expectedDatabase, state: r.state, health: r.health, restarts: r.restarts, role: r.role, database: r.database,
      counted: reasons.length === 0, reasons,
    };
  });
  const measured = { services_own_database: services.filter((s) => s.counted).length, distinct_databases: onDb.size };
  const advisory = ADVISORY.map((c) => { const r = docs.provider.rows.get(c); return { container: c, state: r.state, database: r.database }; });
  return { ok: true, measured, services, advisory };
}

/** The file body: fixed key order, no clock, no path, so the same inputs and stamp give the same bytes. */
export function buildDerivation(providerBytes, marketplaceBytes, stamp) {
  const r = derive(providerBytes.toString('utf8'), marketplaceBytes.toString('utf8'));
  if (!r.ok) return r;
  return {
    ok: true,
    derivation: {
      schema: SCHEMA, tool: TOOL, criterion: CRITERION, stamp,
      measured: r.measured,
      services: r.services,
      advisory: r.advisory,
      sources: [
        { document: DOCUMENTS.provider, sha256: sha256Hex(providerBytes), bytes: providerBytes.length },
        { document: DOCUMENTS.marketplace, sha256: sha256Hex(marketplaceBytes), bytes: marketplaceBytes.length },
      ],
      definition: 'C1_WINDOW_RUNBOOK_2026-12-28.md sections 2 and 5: a service counts when running, healthy, on its expected database and alone on it; distinct = distinct databases of the running services',
      note: 'Derived numbers only, not an evidence record and not a verdict. The window owner builds the ah-c2-evidence-record; two independent verifiers recompute from the two outputs named in sources.',
    },
  };
}

const FLAGS = ['--provider', '--marketplace', '--stamp', '--out-dir', '--now'];
function arg(name, argv) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }
const stampOf = (d) => d.toISOString().replace(/[-:]/g, '').slice(0, 13) + 'Z';

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const pPath = arg('--provider', argv);
  const mPath = arg('--marketplace', argv);
  if (!pPath || !mPath) { io.err('usage: c1-evidence.mjs --provider provider.txt --marketplace marketplace.txt [--stamp YYYYMMDDTHHMMZ] [--out-dir dir]\n'); return 2; }
  const flags = argv.filter((a) => a.startsWith('--'));
  if (new Set(flags).size !== flags.length) { io.err('usage error: a flag is given more than once\n'); return 2; }
  if (flags.some((f) => !FLAGS.includes(f))) { io.err(`usage error: unknown flag (known: ${FLAGS.join(' ')})\n`); return 2; }
  const nowArg = arg('--now', argv);
  const testClock = process.env.KIORLY_C1_EVIDENCE_TEST === '1';
  if (nowArg !== undefined && !testClock) io.err('warning: --now ignored outside tests\n');
  const now = new Date(testClock && nowArg !== undefined ? nowArg : Date.now());
  if (Number.isNaN(now.getTime())) { io.err('usage error: --now is not a valid timestamp\n'); return 2; }
  const stamp = arg('--stamp', argv) ?? stampOf(now);
  if (!STAMP.test(stamp)) { io.err('usage error: --stamp must be YYYYMMDDTHHMMZ\n'); return 2; }
  let pBytes; let mBytes;
  try { pBytes = readFileSync(resolve(pPath)); mBytes = readFileSync(resolve(mPath)); } catch (e) { io.err(`usage error: cannot read input (${e.code ?? e.message})\n`); return 2; }
  const outPath = join(resolve(arg('--out-dir', argv) ?? DEFAULT_OUT_DIR), `c1-${stamp}.json`);
  if (existsSync(outPath)) { io.err('refused: output file already exists, never overwritten\n'); return 1; }
  const r = buildDerivation(pBytes, mBytes, stamp);
  if (!r.ok) {
    for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`);
    io.err('no file written\n');
    return 1;
  }
  const text = `${JSON.stringify(r.derivation, null, 2)}\n`;
  try { writeFileSync(outPath, text, { flag: 'wx' }); } catch (e) { io.err(`refused: cannot create output (${e.code ?? e.message})\n`); return 1; }
  io.out(`wrote c1-${stamp}.json\nsha256 ${sha256Hex(text)}\nmeasured ${JSON.stringify(r.derivation.measured)}\nstatus derived numbers only; evidence input, no verdict\n`);
  return 0;
}

// Realpaths on both sides: Node resolves symlinks in import.meta.url but not in process.argv[1] (macOS /tmp, symlinked checkouts).
// A path that cannot be resolved is exit 2, never a skipped run with exit 0.
function isEntrypoint() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return null; }
}
const entry = isEntrypoint();
if (entry === null) { process.stderr.write('refused: the invoked script path cannot be resolved; the converter did not run\n'); process.exitCode = 2; }
else if (entry) process.exitCode = main();
