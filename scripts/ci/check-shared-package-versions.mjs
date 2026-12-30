#!/usr/bin/env node
// Read-only report of shared-package version/CHANGELOG collisions (closure directive item 3). NOT a required check, NOT wired into any workflow.
// Reads shared repos and their consumers through `gh api` GET calls only (no writes, no network write, node built-ins).
//   node scripts/ci/check-shared-package-versions.mjs [--window N]
// Exit-code contract (never 0 unless the check was complete):
//   0  fully checked and clean (no ERROR; WARN/INFO allowed)
//   1  fully checked, at least one ERROR finding
//   2  could not check or incomplete (gh missing, HTTP 401/403/5xx, CHANGELOG missing or without release headings,
//      PR list truncated at the page cap, unreadable version, lock file or compare status) or bad usage. 2 wins over 1: a partial run is not a verdict.
// Output rule: no input-derived free text. Remote values are printed only as parsed semver, PR numbers, fixed labels or `<invalid:hash8>`.
// Runbook: _docs/governance/SHARED_PACKAGE_RELEASE_COORDINATION.md
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// ---------- semver (full precedence incl. pre-release; build metadata is not accepted) ----------
const NUM = '(0|[1-9]\\d{0,8})';
const PRE_ID = '(?:0|[1-9]\\d{0,8}|\\d*[A-Za-z-][0-9A-Za-z-]*)';
const SEMVER = new RegExp(`^${NUM}\\.${NUM}\\.${NUM}(?:-(${PRE_ID}(?:\\.${PRE_ID})*))?$`);
export const parse = (v) => {
  if (typeof v !== 'string' || v.length > 64) return null;
  const m = SEMVER.exec(v);
  return m ? { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split('.') : null } : null;
};
const cmpPre = (a, b) => {
  if (!a && !b) return 0;
  if (!a) return 1; // a release is above any of its pre-releases
  if (!b) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const an = /^\d+$/.test(a[i]), bn = /^\d+$/.test(b[i]);
    if (an && bn) { if (Number(a[i]) !== Number(b[i])) return Number(a[i]) - Number(b[i]); } else if (an !== bn) return an ? -1 : 1;
    else if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
};
export const cmp = (a, b) => {
  const x = parse(a), y = parse(b);
  if (!x || !y) throw new TypeError('cmp: not a semver');
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
  return cmpPre(x.pre, y.pre);
};
// The only way a remote value reaches the output: parsed semver, or a fixed placeholder with a short hash tag.
export const show = (v) => {
  if (v === null || v === undefined) return '<unreadable>';
  const p = parse(v);
  if (p) return `${p.core.join('.')}${p.pre ? `-${p.pre.join('.')}` : ''}`;
  return `<invalid:${createHash('sha256').update(String(v)).digest('hex').slice(0, 8)}>`;
};
const f = (level, code, msg) => ({ level, code, msg });

// "Next" compares x.y.z cores; a pre-release of the next core counts, and a release or later pre-release closes its own pre-release line.
export function isNextVersion(prev, next) {
  const p = parse(prev), n = parse(next);
  if (!p || !n) return false;
  const [a, b, c] = p.core, [x, y, z] = n.core;
  if (x === a && y === b && z === c) return p.pre !== null;
  return (x === a && y === b && z === c + 1) || (x === a && y === b + 1 && z === 0) || (x === a + 1 && y === 0 && z === 0);
}

// ---------- CHANGELOG ----------
const headingToken = (line) => line.slice(3).split(/\s/)[0].replace(/[:;,]+$/, '');
export function changelogHeadings(text) {
  const out = [];
  String(text ?? '').split(/\r?\n/).forEach((line, i) => { if (line.startsWith('## ') && parse(headingToken(line))) out.push({ version: headingToken(line), line: i + 1 }); });
  return out;
}
const changelogMalformed = (text) => {
  const out = [];
  String(text ?? '').split(/\r?\n/).forEach((line, i) => { if (/^## (?:v|\[)?\d/.test(line) && !parse(headingToken(line))) out.push(i + 1); });
  return out;
};

// Duplicate is an ERROR over the whole file. Order and gaps are checked over the newest `window` headings only (older history has known gaps and displaced headings).
export function checkChangelog(text, { window = 10 } = {}) {
  const findings = [];
  const heads = changelogHeadings(text);
  if (heads.length === 0) return [f('INCOMPLETE', 'CHANGELOG_NO_HEADINGS', 'CHANGELOG has no readable release headings (x.y.z): cannot check it')];
  for (const line of changelogMalformed(text)) findings.push(f('WARN', 'MALFORMED_HEADING', `CHANGELOG line ${line} looks like a release heading but is not x.y.z[-pre]`));
  const seen = [];
  for (const h of heads) { if (seen.some((v) => cmp(v, h.version) === 0)) findings.push(f('ERROR', 'DUPLICATE_HEADING', `CHANGELOG heading ${show(h.version)} appears twice (line ${h.line})`)); seen.push(h.version); }
  const recent = heads.slice(0, window);
  for (let i = 0; i + 1 < recent.length; i++) {
    const newer = recent[i], older = recent[i + 1];
    const c = cmp(newer.version, older.version);
    if (c === 0) continue;
    if (c < 0) findings.push(f('ERROR', 'ORDER', `CHANGELOG ${show(newer.version)} (line ${newer.line}) sits above the higher ${show(older.version)}`));
    else if (!isNextVersion(older.version, newer.version)) findings.push(f('WARN', 'GAP', `CHANGELOG ${show(older.version)} -> ${show(newer.version)} is not previous+1`));
  }
  const unreleased = (String(text).match(/^## Unreleased\b/gm) ?? []).length;
  if (unreleased > 1) findings.push(f('WARN', 'UNRELEASED_STACK', `${unreleased} stacked "Unreleased" sections: the collision class (use release fragments)`));
  return findings;
}

// ---------- open PR bumps ----------
// prs: [{ number, baseVersion, headVersion }]. A bump = head version differs from the version at the PR base.
export function checkOpenPrBumps({ mainVersion, prs }) {
  const findings = [];
  const byVersion = new Map();
  for (const pr of prs) {
    if (pr.headVersion === pr.baseVersion) continue;
    const n = Number(pr.number);
    if (!parse(pr.headVersion)) { findings.push(f('ERROR', 'BAD_VERSION', `PR ${n} declares ${show(pr.headVersion)}, not x.y.z`)); continue; }
    if (cmp(pr.headVersion, mainVersion) <= 0) { findings.push(f('ERROR', 'STALE_BUMP', `PR ${n} bumps to ${show(pr.headVersion)} but main is already ${show(mainVersion)}`)); continue; }
    if (!isNextVersion(mainVersion, pr.headVersion)) findings.push(f('WARN', 'NOT_NEXT', `PR ${n} declares ${show(pr.headVersion)}, not the next version after main ${show(mainVersion)}`));
    const key = show(pr.headVersion);
    byVersion.set(key, [...(byVersion.get(key) ?? []), n]);
  }
  for (const [v, nums] of byVersion) if (nums.length > 1) findings.push(f('ERROR', 'SAME_VERSION', `${nums.map((n) => `PR ${n}`).join(' and ')} both bump to ${v}`));
  return findings;
}

// ---------- consumer pins ----------
// 'unknown' is what the gh adapter returns for HTTP 404 (the pinned commit does not exist in the source repo): a real finding.
// Anything else (empty, garbage, missing) means the answer could not be read: INCOMPLETE, never a verdict.
const COMPARE_STATUSES = new Set(['behind', 'identical', 'ahead', 'diverged', 'unknown']);
const HEX_REF = /^[0-9a-f]{7,40}$/i;
// compareStatus: GitHub compare main...pin.ref ('behind' or 'identical' = the pinned commit is on main).
export function checkConsumerPin({ pin, versionAtRef, compareStatus, mainVersion }) {
  const findings = [];
  const ref8 = HEX_REF.test(String(pin.ref)) ? String(pin.ref).slice(0, 8) : '<invalid-ref>';
  if (versionAtRef !== pin.version) findings.push(f('ERROR', 'PIN_VERSION_MISMATCH', `pin says ${show(pin.version)} but package.json at ${ref8} is ${show(versionAtRef)}`));
  if (!COMPARE_STATUSES.has(compareStatus)) findings.push(f('INCOMPLETE', 'PIN_STATUS_UNREADABLE', `compare status for pinned commit ${ref8} could not be read: cannot check ancestry`));
  else if (compareStatus !== 'behind' && compareStatus !== 'identical') findings.push(f('ERROR', 'PIN_NOT_ON_MAIN', `pinned commit ${ref8} is not an ancestor of main (${compareStatus})`));
  if (parse(pin.version) && parse(mainVersion) && cmp(pin.version, mainVersion) !== 0) findings.push(f('INFO', 'PIN_LAG', `pin ${show(pin.version)}, main ${show(mainVersion)}`));
  return findings;
}

export const DEFAULT_CONFIG = {
  packages: [
    { repo: 'mshall/kiorly-contracts', versionFile: 'package.json', changelog: 'CHANGELOG.md' },
    { repo: 'mshall/kiorly-backend-components', versionFile: 'package.json', changelog: 'CHANGELOG.md' },
    { repo: 'mshall/kiorly-ui-components', versionFile: 'package.json', changelog: 'CHANGELOG.md' },
  ],
  // Consumers that pin @kiorly/platform by commit SHA in libs.lock.json ({ platform: { ref, version } }).
  consumers: [
    { repo: 'mshall/kiorly-marketplace', file: 'libs.lock.json', source: 'mshall/kiorly-backend-components' },
    { repo: 'mshall/kiorly-provider-services', file: 'libs.lock.json', source: 'mshall/kiorly-backend-components' },
  ],
};

const versionOf = (text) => { try { const v = JSON.parse(text)?.version; return typeof v === 'string' ? v : null; } catch { return null; } };

export class CheckError extends Error { constructor(label) { super(label); this.label = label; } }
// Fixed labels only: never echo gh stderr or error text.
export function describeFailure(e) {
  if (e instanceof CheckError) return e.label;
  if (e?.code === 'ENOENT') return 'gh executable not found';
  const m = /\(HTTP (\d{3})\)/.exec(String(e?.stderr ?? ''));
  return m ? `GitHub API HTTP ${m[1]}` : 'gh call failed';
}

export const exitCodeFor = (findings) => (findings.some((x) => x.level === 'INCOMPLETE') ? 2 : findings.some((x) => x.level === 'ERROR') ? 1 : 0);

export async function runChecks(cfg, io, { window = 10 } = {}) {
  const findings = [];
  const add = (scope, list) => list.forEach((x) => findings.push({ ...x, scope }));
  const guard = async (scope, fn) => { try { await fn(); } catch (e) { add(scope, [f('INCOMPLETE', 'IO_FAILURE', `could not read: ${describeFailure(e)}`)]); } };
  const mainVersions = {};
  for (const p of cfg.packages) {
    await guard(p.repo, async () => {
      const mainVersion = versionOf(await io.file(p.repo, p.versionFile, 'main'));
      mainVersions[p.repo] = mainVersion;
      if (!parse(mainVersion)) { add(p.repo, [f('INCOMPLETE', 'UNREADABLE', `cannot read a valid version from ${p.versionFile} on main`)]); return; }
      const log = await io.file(p.repo, p.changelog, 'main');
      if (log === null) add(p.repo, [f('INCOMPLETE', 'CHANGELOG_MISSING', `${p.changelog} not found on main: cannot check it`)]);
      else add(p.repo, checkChangelog(log, { window }));
      const listed = await io.openPrs(p.repo);
      if (!listed || !Array.isArray(listed.prs) || typeof listed.complete !== 'boolean') { add(p.repo, [f('INCOMPLETE', 'PRS_UNREADABLE', 'open PR list has an unexpected shape')]); return; }
      if (!listed.complete) add(p.repo, [f('INCOMPLETE', 'PRS_TRUNCATED', `open PR list hit the ${MAX_PR_PAGES}-page cap: later PRs were not checked`)]);
      const prs = [];
      for (const pr of listed.prs) {
        const baseVersion = versionOf(await io.file(p.repo, p.versionFile, pr.baseSha));
        const headVersion = versionOf(await io.file(p.repo, p.versionFile, pr.headSha));
        if (baseVersion === null || headVersion === null) { add(p.repo, [f('INCOMPLETE', 'PR_UNREADABLE', `PR ${Number(pr.number)}: ${p.versionFile} unreadable at base or head`)]); continue; }
        prs.push({ number: pr.number, baseVersion, headVersion });
      }
      add(p.repo, checkOpenPrBumps({ mainVersion, prs }));
    });
  }
  for (const c of cfg.consumers) {
    await guard(c.repo, async () => {
      const lock = await io.file(c.repo, c.file, 'main');
      let pin = null; try { pin = JSON.parse(lock)?.platform ?? null; } catch { /* reported below */ }
      if (!pin || typeof pin.ref !== 'string' || !HEX_REF.test(pin.ref)) { add(c.repo, [f('INCOMPLETE', 'PIN_UNREADABLE', `no valid platform.ref (hex commit) in ${c.file}`)]); return; }
      const pkg = cfg.packages.find((p) => p.repo === c.source);
      add(c.repo, checkConsumerPin({ pin, versionAtRef: versionOf(await io.file(c.source, pkg.versionFile, pin.ref)), compareStatus: await io.compare(c.source, pin.ref), mainVersion: mainVersions[c.source] }));
    });
  }
  return { findings, exitCode: exitCodeFor(findings) };
}

// ---------- gh GET io ----------
export const MAX_PR_PAGES = 20; // 2000 open PRs; beyond that the run is INCOMPLETE, never clean
const PAGE = 100;
const SHA40 = /^[0-9a-f]{40}$/;
export function makeGhIo(run) {
  const gh = run; // `run` receives the args after `gh api`
  return {
    // A 404 on a file is null; any other gh failure throws (no silent pass).
    file: async (repo, path, ref) => {
      if (ref !== 'main' && !HEX_REF.test(String(ref))) throw new CheckError('refused a non-commit ref');
      try { return gh(['-H', 'Accept: application/vnd.github.raw', `repos/${repo}/contents/${path}?ref=${ref}`]); } catch (e) {
        if (String(e.stderr ?? '').includes('(HTTP 404)')) return null; throw e;
      }
    },
    openPrs: async (repo) => {
      const prs = [];
      for (let page = 1; page <= MAX_PR_PAGES; page++) {
        const rows = JSON.parse(gh([`repos/${repo}/pulls?state=open&base=main&per_page=${PAGE}&page=${page}`, '--jq', '[.[]|{number,baseSha:.base.sha,headSha:.head.sha}]']));
        if (!Array.isArray(rows)) throw new CheckError('unexpected PR list shape');
        for (const r of rows) if (!Number.isSafeInteger(r?.number) || !SHA40.test(r?.baseSha) || !SHA40.test(r?.headSha)) throw new CheckError('malformed PR row');
        prs.push(...rows);
        if (rows.length < PAGE) return { prs, complete: true };
      }
      return { prs, complete: false };
    },
    compare: async (repo, ref) => {
      try { return gh([`repos/${repo}/compare/main...${ref}`, '--jq', '.status']).trim(); } catch (e) {
        if (String(e.stderr ?? '').includes('(HTTP 404)')) return 'unknown'; throw e;
      }
    },
  };
}
export const MAX_BUFFER = 32 * 1024 * 1024;
export const realRun = (args) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'] });
export const ghIo = makeGhIo(realRun);

// ---------- CLI ----------
export function parseArgs(argv) {
  let window = 10;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--window') {
      const v = argv[++i];
      if (!/^[1-9]\d{0,3}$/.test(v ?? '')) return { error: '--window needs a positive integer' };
      window = Number(v);
    } else return { error: 'unknown argument' };
  }
  return { window };
}
const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').slice(0, 300);
export function render({ findings, exitCode }) {
  const lines = findings.map((x) => clean(`${x.level.padEnd(10)} ${x.code} [${x.scope}] ${x.msg}`));
  lines.push(`${findings.length} finding(s), ${findings.filter((x) => x.level === 'ERROR').length} ERROR, ${findings.filter((x) => x.level === 'INCOMPLETE').length} INCOMPLETE; exit ${exitCode}`);
  return lines.join('\n');
}

export async function cli(argv, io = ghIo, cfg = DEFAULT_CONFIG) {
  const args = parseArgs(argv);
  if (args.error) return { code: 2, text: `usage: check-shared-package-versions.mjs [--window N]: ${args.error}; exit 2` };
  try { const res = await runChecks(cfg, io, { window: args.window }); return { code: res.exitCode, text: render(res) }; } catch { return { code: 2, text: 'INCOMPLETE internal error; exit 2' }; }
}

const isMain = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const { code, text } = await cli(process.argv.slice(2));
  console.log(text);
  process.exit(code);
}
