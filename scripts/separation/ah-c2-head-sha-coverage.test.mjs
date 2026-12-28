#!/usr/bin/env node
// Q-497 (AH-C2 criterion 4): owner-app head SHA coverage check, read-only. RED-FIRST tests.
//
// Hermetic: every manifest, owner-app heads file and SHA below is synthetic and lives in a temporary directory.
// Nothing here reads or writes the real `_docs/separation/ah-c2-manifest.json`, so the manifest's transient
// candidate state (null heads today, frozen heads later) can never turn these tests red or green.
// Read-only: the CLI is run against temp files only; no network, no database, no AWS, no evidence registration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  OWNER_APP_REPOS, VERDICT_COVERED, VERDICT_NOT_COVERED, checkHeadCoverage, entrypointState, main, renderReport,
} from './ah-c2-head-sha-coverage.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'ah-c2-head-sha-coverage.mjs');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const hex40 = (seed) => createHash('sha1').update(`q497-fixture-${seed}`).digest('hex');

// The four owner-app repos, in the manifest candidate order, with four distinct synthetic 40-hex heads.
const HEADS = {
  clinic: hex40('clinic-head'),
  marketplace: hex40('marketplace-head'),
  'provider-services': hex40('provider-services-head'),
  'backend-components': hex40('backend-components-head'),
};
const STALE = hex40('clinic-old-candidate');

function manifestWith(repos) {
  return { schemaVersion: 1, tool: 'ah-c2-verify', candidate: { note: 'q497 hermetic fixture', repos } };
}

/** Manifest whose candidate block covers all four owner-app heads exactly. */
function coveredManifest() {
  return manifestWith(Object.fromEntries(OWNER_APP_REPOS.map((repo) => [repo, { sha: HEADS[repo] }])));
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'q497-head-sha-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Run the real CLI as a child process against hermetic files; returns { status, stdout, stderr }. */
function runCli(manifest, heads) {
  const dir = mkdtempSync(join(tmpdir(), 'q497-cli-'));
  try {
    const manifestPath = join(dir, 'manifest.json');
    const headsPath = join(dir, 'heads.json');
    writeFileSync(manifestPath, typeof manifest === 'string' ? manifest : JSON.stringify(manifest, null, 2));
    writeFileSync(headsPath, typeof heads === 'string' ? heads : JSON.stringify(heads, null, 2));
    const r = spawnSync(process.execPath, [SCRIPT, '--manifest', manifestPath, '--heads', headsPath], { encoding: 'utf8' });
    return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const codes = (result) => result.findings.map((f) => `${f.code}:${f.repo}`);
const statusOf = (result, repo) => result.rows.find((r) => r.repo === repo)?.status;

test('the four owner-app repos are the fixed manifest candidate keys, in order', () => {
  assert.deepEqual(OWNER_APP_REPOS, ['clinic', 'marketplace', 'provider-services', 'backend-components']);
});

test('GREEN control: manifest candidate block equals the four owner-app heads -> COVERED, no findings', () => {
  const result = checkHeadCoverage(coveredManifest(), HEADS);
  assert.equal(result.verdict, VERDICT_COVERED);
  assert.equal(result.covered, true);
  assert.equal(result.total, 4);
  assert.equal(result.matched, 4);
  assert.deepEqual(result.findings, []);
  for (const repo of OWNER_APP_REPOS) assert.equal(statusOf(result, repo), 'OK');
  assert.equal(runCli(coveredManifest(), HEADS).status, 0);
});

test('RED missing SHA: a null candidate SHA for one repo is MISSING_SHA, the other three stay OK', () => {
  const manifest = coveredManifest();
  manifest.candidate.repos.clinic.sha = null;
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.equal(result.covered, false);
  assert.equal(result.matched, 3);
  assert.deepEqual(codes(result), ['MISSING_SHA:clinic']);
  assert.equal(statusOf(result, 'clinic'), 'MISSING_SHA');
  const cli = runCli(manifest, HEADS);
  assert.equal(cli.status, 1);
  assert.match(cli.stdout, /Verdict: NOT_COVERED/);
  assert.match(cli.stdout, /MISSING_SHA clinic/);
});

test('RED missing SHA: a repo key absent from candidate.repos is MISSING_SHA too', () => {
  const manifest = coveredManifest();
  delete manifest.candidate.repos.marketplace;
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.deepEqual(codes(result), ['MISSING_SHA:marketplace']);
  assert.equal(statusOf(result, 'marketplace'), 'MISSING_SHA');
});

test('RED missing SHA: all four null (today\'s manifest shape) -> zero covered, four MISSING_SHA, exit 1', () => {
  const manifest = manifestWith(Object.fromEntries(OWNER_APP_REPOS.map((repo) => [repo, { sha: null }])));
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.equal(result.matched, 0);
  assert.deepEqual(codes(result), [
    'MISSING_SHA:clinic', 'MISSING_SHA:marketplace', 'MISSING_SHA:provider-services', 'MISSING_SHA:backend-components',
  ]);
  assert.equal(runCli(manifest, HEADS).status, 1);
});

test('RED extra SHA: a non-null candidate SHA for a fifth repo outside the four owner-app repos is EXTRA_SHA', () => {
  const manifest = coveredManifest();
  manifest.candidate.repos['kiorly-workspace'] = { sha: hex40('workspace-extra') };
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.equal(result.matched, 4); // the four owner-app heads are still present; the extra SHA still fails coverage
  assert.deepEqual(codes(result), ['EXTRA_SHA:kiorly-workspace']);
  const cli = runCli(manifest, HEADS);
  assert.equal(cli.status, 1);
  assert.match(cli.stdout, /EXTRA_SHA kiorly-workspace/);
});

test('RED extra SHA: an extra candidate repo with sha null is EXTRA_REPO (never silently ignored)', () => {
  const manifest = coveredManifest();
  manifest.candidate.repos['kiorly-ui-components'] = { sha: null };
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.deepEqual(codes(result), ['EXTRA_REPO:kiorly-ui-components']);
});

test('RED stale SHA: a candidate SHA that is an older head of the same repo (matches no owner-app head) is STALE_SHA', () => {
  const manifest = coveredManifest();
  manifest.candidate.repos.clinic.sha = STALE;
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.deepEqual(codes(result), ['STALE_SHA:clinic']);
  assert.equal(statusOf(result, 'clinic'), 'STALE_SHA');
  assert.equal(result.rows.find((r) => r.repo === 'clinic').manifestSha, STALE);
  const cli = runCli(manifest, HEADS);
  assert.equal(cli.status, 1);
  assert.match(cli.stdout, /STALE_SHA clinic/);
});

test('RED wrong repo: a repo\'s candidate SHA carrying ANOTHER repo\'s owner-app head is WRONG_REPO, not STALE_SHA', () => {
  const manifest = coveredManifest();
  manifest.candidate.repos.marketplace.sha = HEADS.clinic;
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.deepEqual(codes(result), ['WRONG_REPO:marketplace']);
  const f = result.findings[0];
  assert.equal(f.actualRepo, 'clinic');
  assert.equal(statusOf(result, 'marketplace'), 'WRONG_REPO');
  assert.equal(statusOf(result, 'clinic'), 'OK');
});

test('RED wrong repo: swapped clinic <-> marketplace heads flag BOTH wrong-repo entries, none missing, exit 1', () => {
  const manifest = coveredManifest();
  manifest.candidate.repos.clinic.sha = HEADS.marketplace;
  manifest.candidate.repos.marketplace.sha = HEADS.clinic;
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.equal(result.matched, 2);
  assert.deepEqual(codes(result), ['WRONG_REPO:clinic', 'WRONG_REPO:marketplace']);
  assert.equal(result.findings.find((f) => f.repo === 'clinic').actualRepo, 'marketplace');
  assert.equal(result.findings.find((f) => f.repo === 'marketplace').actualRepo, 'clinic');
  assert.equal(runCli(manifest, HEADS).status, 1);
});

test('RED wrong repo: the same candidate SHA copied to two repo keys flags the copy as WRONG_REPO', () => {
  const manifest = coveredManifest();
  manifest.candidate.repos.clinic.sha = HEADS.marketplace; // marketplace keeps its own correct copy
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.deepEqual(codes(result), ['WRONG_REPO:clinic']);
  assert.equal(statusOf(result, 'marketplace'), 'OK');
});

test('RED fail closed: malformed, short, uppercase or placeholder candidate SHAs are INVALID_SHA', () => {
  for (const bad of ['abc123', HEADS.clinic.toUpperCase(), 'a'.repeat(40), `${HEADS.clinic} `]) {
    const manifest = coveredManifest();
    manifest.candidate.repos['provider-services'].sha = bad;
    const result = checkHeadCoverage(manifest, HEADS);
    assert.equal(result.verdict, VERDICT_NOT_COVERED, `bad sha ${JSON.stringify(bad)}`);
    assert.deepEqual(codes(result), ['INVALID_SHA:provider-services']);
  }
});

test('combinations: stale + wrong repo + extra + missing all reported in one run, deterministic order', () => {
  const manifest = coveredManifest();
  manifest.candidate.repos.clinic.sha = STALE;
  manifest.candidate.repos.marketplace.sha = HEADS['provider-services'];
  manifest.candidate.repos['provider-services'].sha = null;
  manifest.candidate.repos['kiorly-workspace'] = { sha: hex40('ws') };
  const result = checkHeadCoverage(manifest, HEADS);
  assert.equal(result.verdict, VERDICT_NOT_COVERED);
  assert.deepEqual(codes(result), [
    'STALE_SHA:clinic', 'WRONG_REPO:marketplace', 'MISSING_SHA:provider-services', 'EXTRA_SHA:kiorly-workspace',
  ]);
  assert.equal(result.matched, 1); // backend-components only
});

test('heads input must be exactly the four owner-app repos with valid distinct 40-hex SHAs (exit 2)', () => {
  assert.equal(runCli(coveredManifest(), { ...HEADS, clinic: undefined }).status, 2);
  const missing = { ...HEADS };
  delete missing['backend-components'];
  const rMissing = runCli(coveredManifest(), missing);
  assert.equal(rMissing.status, 2);
  assert.match(rMissing.stderr, /HEADS_MISSING_REPO/);
  const rExtra = runCli(coveredManifest(), { ...HEADS, 'kiorly-workspace': hex40('ws') });
  assert.equal(rExtra.status, 2);
  assert.match(rExtra.stderr, /HEADS_UNKNOWN_REPO/);
  for (const bad of ['abc', 'A'.repeat(40), 'a'.repeat(40)]) {
    const r = runCli(coveredManifest(), { ...HEADS, clinic: bad });
    assert.equal(r.status, 2, `bad head ${bad}`);
    assert.match(r.stderr, /HEADS_INVALID_SHA/);
  }
  const dup = runCli(coveredManifest(), { ...HEADS, marketplace: HEADS.clinic });
  assert.equal(dup.status, 2);
  assert.match(dup.stderr, /HEADS_DUPLICATE_SHA/);
});

test('input errors: unreadable/invalid manifest or heads JSON and bad argv are exit 2, never a false COVERED', () => {
  assert.equal(runCli('{not json', HEADS).status, 2);
  assert.equal(runCli(coveredManifest(), '{not json').status, 2);
  assert.equal(runCli({ schemaVersion: 1 }, HEADS).status, 2);
  assert.equal(runCli(manifestWith(null), HEADS).status, 2);
  assert.equal(runCli(coveredManifest(), null).status, 2);
  const io = { out: () => {}, err: () => {} };
  assert.equal(main([], io), 2);
  assert.equal(main(['--bogus', 'x'], io), 2);
  assert.equal(main(['--manifest', '/no/such/file.json', '--heads', '/no/such/heads.json'], io), 2);
});

test('entrypoint guard: invoked through a symlink to the script, NOT_COVERED exits 1 with report, usage error exits 2', (t) => {
  const dir = tempDir(t);
  const manifestPath = join(dir, 'manifest.json');
  const headsPath = join(dir, 'heads.json');
  const link = join(dir, 'coverage-link.mjs');
  symlinkSync(SCRIPT, link);
  writeFileSync(headsPath, JSON.stringify(HEADS, null, 2));
  const runLink = (args) => spawnSync(process.execPath, [link, ...args], { encoding: 'utf8' });

  // NOT_COVERED through the symlink: must run the check and return 1, never a silent exit 0.
  const gap = coveredManifest();
  gap.candidate.repos.clinic.sha = null;
  writeFileSync(manifestPath, JSON.stringify(gap, null, 2));
  let r = runLink(['--manifest', manifestPath, '--heads', headsPath]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /Verdict: NOT_COVERED — 3 of 4 owner-app head SHAs covered/);
  assert.match(r.stdout, /MISSING_SHA clinic/);
  assert.equal(r.stderr, '');

  // COVERED through the symlink: exit 0 AND the report is printed (the old guard printed nothing).
  writeFileSync(manifestPath, JSON.stringify(coveredManifest(), null, 2));
  r = runLink(['--manifest', manifestPath, '--heads', headsPath]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Verdict: COVERED — 4 of 4 owner-app head SHAs covered/);

  // Usage error through the symlink: exit 2 and usage on stderr, no report.
  r = runLink([]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage error: --heads is required/);
  assert.equal(r.stdout, '');

  // Bad input through the symlink: exit 2, never exit 0.
  writeFileSync(manifestPath, '{not json');
  r = runLink(['--manifest', manifestPath, '--heads', headsPath]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /input error: cannot read manifest JSON/);
  assert.equal(r.stdout, '');
});

test('entrypoint guard: invoked through a symlinked parent directory exits 1 on NOT_COVERED', (t) => {
  const dir = tempDir(t);
  const linkDir = join(dir, 'linked-separation');
  symlinkSync(HERE, linkDir, 'dir');
  const manifestPath = join(dir, 'manifest.json');
  const headsPath = join(dir, 'heads.json');
  const gap = coveredManifest();
  gap.candidate.repos.marketplace.sha = null;
  writeFileSync(manifestPath, JSON.stringify(gap, null, 2));
  writeFileSync(headsPath, JSON.stringify(HEADS, null, 2));
  const r = spawnSync(process.execPath, [join(linkDir, 'ah-c2-head-sha-coverage.mjs'), '--manifest', manifestPath, '--heads', headsPath], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stdout, /Verdict: NOT_COVERED — 3 of 4 owner-app head SHAs covered/);
  assert.match(r.stdout, /MISSING_SHA marketplace/);
  assert.equal(r.stderr, '');
});

test('entrypointState resolves both sides via realpath and returns null (exit 2, fail closed) for an unresolvable argv path', (t) => {
  const self = pathToFileURL(SCRIPT).href;
  assert.equal(entrypointState(SCRIPT, self), true);
  assert.equal(entrypointState(join(HERE, 'ah-c2-verify.mjs'), self), false);
  assert.equal(entrypointState(undefined, self), false);
  assert.equal(entrypointState(join(HERE, 'no-such-ah-c2-head-sha-coverage.mjs'), self), null);
  const dir = tempDir(t);
  const link = join(dir, 'coverage-link.mjs');
  symlinkSync(SCRIPT, link);
  assert.equal(entrypointState(link, self), true);
});

test('read-only guarantee: module imports no write/spawn/network API and the CLI never touches input files', (t) => {
  const source = readFileSync(SCRIPT, 'utf8');
  for (const forbidden of ['writeFileSync', 'appendFileSync', 'rmSync', 'unlinkSync', 'mkdirSync', 'renameSync',
    'node:child_process', 'child_process', 'node:http', 'node:https', 'node:net', 'fetch(']) {
    assert.equal(source.includes(forbidden), false, `forbidden API in read-only script: ${forbidden}`);
  }
  const dir = tempDir(t);
  const manifestPath = join(dir, 'manifest.json');
  const headsPath = join(dir, 'heads.json');
  const manifestText = `${JSON.stringify(coveredManifest(), null, 2)}\n`;
  const headsText = `${JSON.stringify(HEADS, null, 2)}\n`;
  writeFileSync(manifestPath, manifestText);
  writeFileSync(headsPath, headsText);
  const before = { manifest: sha256(readFileSync(manifestPath)), heads: sha256(readFileSync(headsPath)),
    entries: readdirSync(dir).sort(), mtime: statSync(manifestPath).mtimeMs };
  const r = spawnSync(process.execPath, [SCRIPT, '--manifest', manifestPath, '--heads', headsPath], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(sha256(readFileSync(manifestPath)), before.manifest);
  assert.equal(sha256(readFileSync(headsPath)), before.heads);
  assert.deepEqual(readdirSync(dir).sort(), before.entries); // no report file, temp file or backup written
  assert.equal(statSync(manifestPath).mtimeMs, before.mtime);
});

test('report: deterministic Markdown, labelled UNVERIFIED, names every repo and never claims criterion 4 MET', () => {
  const result = checkHeadCoverage(coveredManifest(), HEADS);
  const md = renderReport(result, { manifestLabel: 'ah-c2-manifest.json', headsLabel: 'heads.json' });
  assert.equal(md, renderReport(checkHeadCoverage(coveredManifest(), HEADS), { manifestLabel: 'ah-c2-manifest.json', headsLabel: 'heads.json' }));
  assert.match(md, /^Label: UNVERIFIED/m);
  assert.match(md, /never claims criterion 4 MET/i);
  assert.match(md, /^\| Repo \| Owner-app head SHA \| Manifest candidate SHA \| Status \|$/m);
  for (const repo of OWNER_APP_REPOS) assert.ok(md.includes(`| ${repo} | ${HEADS[repo]} | ${HEADS[repo]} | OK |`), repo);
  assert.doesNotMatch(md, /\bC4\b.*\bMET\b(?!.*never)/);
  assert.doesNotMatch(md, /\bMET\b\s*$/m);
  const gapMd = renderReport(checkHeadCoverage(manifestWith({
    clinic: { sha: null }, marketplace: { sha: STALE }, 'provider-services': { sha: HEADS.clinic }, 'backend-components': { sha: HEADS['backend-components'] },
  }), HEADS), { manifestLabel: 'm.json', headsLabel: 'h.json' });
  assert.match(gapMd, /Verdict: NOT_COVERED — 1 of 4 owner-app head SHAs covered/);
  assert.match(gapMd, /MISSING_SHA clinic: /);
  assert.match(gapMd, /STALE_SHA marketplace: /);
  assert.match(gapMd, /WRONG_REPO provider-services: .*clinic/);
});
