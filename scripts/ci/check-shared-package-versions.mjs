#!/usr/bin/env node
// Read-only report of shared-package version/CHANGELOG collisions (closure directive item 3). NOT a required check, NOT wired into any workflow.
// Reads three shared repos and their consumers through `gh api` GET calls only (no writes, no network write, node built-ins).
//   node scripts/ci/check-shared-package-versions.mjs [--window N]      exit 1 only when a finding is ERROR
// Runbook: _docs/governance/SHARED_PACKAGE_RELEASE_COORDINATION.md
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const parse = (v) => { const m = SEMVER.exec(String(v ?? '')); return m ? m.slice(1).map(Number) : null; };
const cmp = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
const f = (level, code, msg) => ({ level, code, msg });

export function isNextVersion(prev, next) {
  const p = parse(prev), n = parse(next);
  if (!p || !n) return false;
  return (n[0] === p[0] && n[1] === p[1] && n[2] === p[2] + 1) || (n[0] === p[0] && n[1] === p[1] + 1 && n[2] === 0) || (n[0] === p[0] + 1 && n[1] === 0 && n[2] === 0);
}

export function changelogHeadings(text) {
  const out = [];
  text.split('\n').forEach((line, i) => { const m = /^## (\d+\.\d+\.\d+)\b/.exec(line); if (m) out.push({ version: m[1], line: i + 1 }); });
  return out;
}

// Duplicate and order are ERRORs over the whole file; gaps are WARNs over the newest `window` headings (older history has known gaps).
export function checkChangelog(text, { window = 10 } = {}) {
  const findings = [];
  const heads = changelogHeadings(text);
  const seen = new Set();
  for (const h of heads) { if (seen.has(h.version)) findings.push(f('ERROR', 'DUPLICATE_HEADING', `CHANGELOG heading ${h.version} appears twice (line ${h.line})`)); seen.add(h.version); }
  const recent = heads.slice(0, window);
  for (let i = 0; i + 1 < recent.length; i++) {
    const newer = recent[i], older = recent[i + 1];
    if (newer.version === older.version) continue;
    if (cmp(newer.version, older.version) < 0) findings.push(f('ERROR', 'ORDER', `CHANGELOG ${newer.version} (line ${newer.line}) sits above the higher ${older.version}`));
    else if (!isNextVersion(older.version, newer.version)) findings.push(f('WARN', 'GAP', `CHANGELOG ${older.version} -> ${newer.version} is not previous+1`));
  }
  const unreleased = (text.match(/^## Unreleased\b/gm) ?? []).length;
  if (unreleased > 1) findings.push(f('WARN', 'UNRELEASED_STACK', `${unreleased} stacked "Unreleased" sections: the collision class (use release fragments)`));
  return findings;
}

// prs: [{ number, baseVersion, headVersion }]. A bump = head version differs from the version at the PR base.
export function checkOpenPrBumps({ mainVersion, prs }) {
  const findings = [];
  const byVersion = new Map();
  for (const pr of prs) {
    if (pr.headVersion === pr.baseVersion) continue;
    if (!parse(pr.headVersion)) { findings.push(f('ERROR', 'BAD_VERSION', `PR ${pr.number} declares "${pr.headVersion}", not x.y.z`)); continue; }
    if (cmp(pr.headVersion, mainVersion) <= 0) { findings.push(f('ERROR', 'STALE_BUMP', `PR ${pr.number} bumps to ${pr.headVersion} but main is already ${mainVersion}`)); continue; }
    if (!isNextVersion(mainVersion, pr.headVersion)) findings.push(f('WARN', 'NOT_NEXT', `PR ${pr.number} declares ${pr.headVersion}, not the next version after main ${mainVersion}`));
    byVersion.set(pr.headVersion, [...(byVersion.get(pr.headVersion) ?? []), pr.number]);
  }
  for (const [v, nums] of byVersion) if (nums.length > 1) findings.push(f('ERROR', 'SAME_VERSION', `${nums.map((n) => `PR ${n}`).join(' and ')} both bump to ${v}`));
  return findings;
}

// compareStatus: GitHub compare main...pin.ref ('behind' or 'identical' = the pinned commit is on main).
export function checkConsumerPin({ pin, versionAtRef, compareStatus, mainVersion }) {
  const findings = [];
  if (versionAtRef !== pin.version) findings.push(f('ERROR', 'PIN_VERSION_MISMATCH', `pin says ${pin.version} but package.json at ${String(pin.ref).slice(0, 8)} is ${versionAtRef ?? 'unreadable'}`));
  if (compareStatus !== 'behind' && compareStatus !== 'identical') findings.push(f('ERROR', 'PIN_NOT_ON_MAIN', `pinned commit ${String(pin.ref).slice(0, 8)} is not an ancestor of main (${compareStatus ?? 'unknown'})`));
  if (parse(pin.version) && parse(mainVersion) && pin.version !== mainVersion) findings.push(f('INFO', 'PIN_LAG', `pin ${pin.version}, main ${mainVersion}`));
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

const versionOf = (text) => { try { return JSON.parse(text).version ?? null; } catch { return null; } };

export async function runChecks(cfg, io, { window = 10 } = {}) {
  const findings = [];
  const add = (scope, list) => list.forEach((x) => findings.push({ ...x, scope }));
  const mainVersions = {};
  for (const p of cfg.packages) {
    const mainVersion = versionOf(await io.file(p.repo, p.versionFile, 'main'));
    mainVersions[p.repo] = mainVersion;
    if (!mainVersion) { add(p.repo, [f('ERROR', 'UNREADABLE', `cannot read ${p.versionFile} on main`)]); continue; }
    const log = await io.file(p.repo, p.changelog, 'main');
    if (log) add(p.repo, checkChangelog(log, { window }));
    const prs = [];
    for (const pr of await io.openPrs(p.repo)) {
      prs.push({ number: pr.number, baseVersion: versionOf(await io.file(p.repo, p.versionFile, pr.baseSha)), headVersion: versionOf(await io.file(p.repo, p.versionFile, pr.headSha)) });
    }
    add(p.repo, checkOpenPrBumps({ mainVersion, prs }));
  }
  for (const c of cfg.consumers) {
    const lock = await io.file(c.repo, c.file, 'main');
    let pin = null; try { pin = JSON.parse(lock)?.platform ?? null; } catch { /* reported below */ }
    if (!pin?.ref) { add(c.repo, [f('ERROR', 'PIN_UNREADABLE', `no platform.ref in ${c.file}`)]); continue; }
    const pkg = cfg.packages.find((p) => p.repo === c.source);
    add(c.repo, checkConsumerPin({ pin, versionAtRef: versionOf(await io.file(c.source, pkg.versionFile, pin.ref)), compareStatus: await io.compare(c.source, pin.ref), mainVersion: mainVersions[c.source] }));
  }
  return { findings, exitCode: findings.some((x) => x.level === 'ERROR') ? 1 : 0 };
}

// gh GET calls only. A 404 on a file is null; any other gh failure throws (no silent pass).
function gh(args) { return execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }); }
export const ghIo = {
  file: async (repo, path, ref) => {
    try { return gh(['-H', 'Accept: application/vnd.github.raw', `repos/${repo}/contents/${path}?ref=${ref}`]); } catch (e) {
      if (String(e.stderr ?? '').includes('(HTTP 404)')) return null; throw e;
    }
  },
  openPrs: async (repo) => JSON.parse(gh([`repos/${repo}/pulls?state=open&base=main&per_page=100`, '--jq', '[.[]|{number,baseSha:.base.sha,headSha:.head.sha}]'])),
  compare: async (repo, ref) => gh([`repos/${repo}/compare/main...${ref}`, '--jq', '.status']).trim(),
};

const isMain = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const wi = process.argv.indexOf('--window');
  const { findings, exitCode } = await runChecks(DEFAULT_CONFIG, ghIo, { window: wi > 0 ? Number(process.argv[wi + 1]) : 10 });
  for (const x of findings) console.log(`${x.level.padEnd(5)} ${x.code} [${x.scope}] ${x.msg}`);
  console.log(`${findings.length} finding(s), ${findings.filter((x) => x.level === 'ERROR').length} ERROR; exit ${exitCode}`);
  process.exit(exitCode);
}
