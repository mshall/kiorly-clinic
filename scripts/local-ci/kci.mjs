#!/usr/bin/env node
// Kiorly Local CI runner (bootstrap MVP). One zero-dependency entry point. Canonical design: _docs/governance/LOCAL_CI_PLATFORM.md.
//   enroll [--label L] [--class C]       create this device's signing identity (private key stays in ~/.kiorly-local-ci/keys)
//   revoke <deviceId>                    revoke a device: its evidence stops verifying
//   discover [--repo R]                  outbound poll (gh, read only): enqueue open PR heads and the base-branch tip
//   work [--max-jobs N] [--loop]         lease jobs, qualify them, write signed evidence
//   gate --repo R --pr N | --branch B    fail-closed merge decision, or post-merge audit of a branch tip (exit 0 ALLOW, 1 DENY)
//   report --repo R --sha S --class C --state S [--post]   sanitized commit status (DRY RUN unless --post and KCI_STATUS_TOKEN)
//   export --repo R --sha S [--ttl-hours N]   sanitized, signed public evidence for one exact commit (no secrets, logs or paths)
//   verify-evidence --file F --repo R --sha S --classes A,B [--tree T]   fail-closed check of a sanitized document (exit 0 ALLOW, 1 DENY)
//   status                               queue, devices, worker heartbeat
//   select --repo R --pr N               show the affected selection for a PR
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { home, git, isSha, KCI_VERSION } from './lib/util.mjs';
import { Queue } from './lib/queue.mjs';
import { loadConfig, profileFor, configVersion } from './lib/config.mjs';
import { enroll, revoke, readRegistry, activeDevice, readEvidence, verifyChecksums, evidencePath } from './lib/evidence.mjs';
import { listOpenPrs, branchTip, prLive } from './lib/github.mjs';
import { select } from './lib/affected.mjs';
import { admit, availableMemMiB } from './lib/budget.mjs';
import { decide } from './lib/gate.mjs';
import { discoverRepo } from './lib/discover.mjs';
import { runJob, mergeTreeOf, changedFiles } from './lib/runner.mjs';
import { postStatus } from './lib/reporter.mjs';
import { exportPublic, verifyRaw, SCHEMA_ID } from './lib/sanitized.mjs';

const { positionals, values: v } = parseArgs({ allowPositionals: true, options: {
  repo: { type: 'string' }, branch: { type: 'string' }, pr: { type: 'string' }, sha: { type: 'string' }, class: { type: 'string' }, state: { type: 'string' },
  label: { type: 'string' }, file: { type: 'string' }, classes: { type: 'string' }, tree: { type: 'string' }, 'ttl-hours': { type: 'string' }, post: { type: 'boolean' }, 'max-jobs': { type: 'string' }, 'max-age-hours': { type: 'string' }, loop: { type: 'boolean' }, json: { type: 'boolean' },
} });
const h = home(); const cmd = positionals[0];
const out = (x) => console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 2));
const queue = () => new Queue(path.join(h, 'queue.sqlite'));
const stamp = () => new Date().toISOString();

async function discover(cfg) {
  const q = queue(); const report = [];
  for (const repo of v.repo ? [v.repo] : Object.keys(cfg.repos)) report.push(...discoverRepo({ repo, prof: profileFor(cfg, repo), queue: q, gh: { listOpenPrs, branchTip } }));
  q.close(); return report;
}

async function work(cfg) {
  const dev = activeDevice(h); if (!dev) throw new Error('no enrolled device: run `kci enroll` first');
  const q = queue(); const owner = `${dev.id}:${process.pid}`; let n = 0; const max = Number(v['max-jobs'] ?? 1);
  const beatFile = path.join(h, 'worker-heartbeat.json');
  const heartbeat = () => fs.writeFileSync(beatFile, JSON.stringify({ deviceId: dev.id, at: stamp(), pid: process.pid }));
  for (;;) {
    heartbeat();
    const adm = admit({ running: 0, freeMemMiB: availableMemMiB(), load1: os.loadavg()[0], cpus: os.cpus().length }, cfg.budget);
    if (!adm.admit) { out(`not admitted: ${adm.reason}`); if (!v.loop) break; await new Promise((r) => setTimeout(r, 30000)); continue; }
    const job = q.lease(owner, 120000);
    if (!job) { if (!v.loop) break; await new Promise((r) => setTimeout(r, 15000)); continue; }
    const res = await runJob({ job, profile: profileFor(cfg, job.repo), queue: q, owner, h, wtRoot: cfg.worktreeRoot, deviceId: dev.id, log: out });
    out(`job ${job.id} ${res.state}`); n++;
    if (['PASSED', 'FAILED'].includes(res.state)) { try { const prof = profileFor(cfg, job.repo); exportPublic({ repo: job.repo, head: job.head_sha, profileId: prof.profileId ?? job.repo.split('/')[1], h, ttlMs: (cfg.maxEvidenceAgeHours ?? 24) * 3600e3 }); } catch (e) { out(`sanitized export skipped: ${e.message}`); } }
    if (!v.loop && n >= max) break;
  }
  q.close();
}

function liveFor(repo, prof) {
  try {
    const pr = prLive(repo, Number(v.pr));
    return { state: pr.merged ? 'merged' : pr.state, head: pr.head, baseSha: branchTip(repo, pr.baseRef), author: pr.author, sameRepo: pr.headRepo === pr.baseRepo, baseRef: pr.baseRef };
  } catch { return null; } // offline or API error: the gate denies
}

async function gate(cfg) {
  const repo = v.repo; const prof = profileFor(cfg, repo);
  let live = null; let required = []; let mt = null;
  if (v.branch) { // qualification of a branch tip (post-merge audit): full required set, identity = the tip tree
    try { const head = branchTip(repo, v.branch); live = { kind: 'branch', state: 'open', head, baseSha: '', author: null, sameRepo: true }; git(prof.localClone, ['fetch', '--quiet', 'origin']); mt = git(prof.localClone, ['rev-parse', `${head}^{tree}`]).stdout.trim() || null; required = prof.required ?? []; } catch { live = null; }
  } else live = liveFor(repo, prof);
  if (!v.branch && live && isSha(live.head) && isSha(live.baseSha)) {
    git(prof.localClone, ['fetch', '--quiet', 'origin']);
    mt = mergeTreeOf(prof.localClone, live.baseSha, live.head);
    required = select(changedFiles(prof.localClone, live.baseSha, live.head), prof).classes;
  }
  const res = decide({
    repo, live, required, registry: readRegistry(h), configVersion: configVersion(prof), mergeTreeNow: mt, trustedAuthors: prof.trustedAuthors ?? [],
    maxAgeMs: (cfg.maxEvidenceAgeHours ?? 24) * 3600e3,
    readEvidence: (cls) => readEvidence(repo, live.head, cls, h),
    checksumProblems: (rec) => verifyChecksums(rec, path.dirname(evidencePath(repo, rec.head, rec.class, h))),
  });
  out({ decision: res.allow ? 'ALLOW' : 'DENY', repo, ...(v.branch ? { branch: v.branch } : { pr: Number(v.pr) }), head: live?.head?.slice(0, 8) ?? null, required, problems: res.problems });
  process.exit(res.allow ? 0 : 1);
}

async function main() {
  if (cmd === 'enroll') return out(enroll({ h, label: v.label ?? os.hostname().split('.')[0].replace(/\d+/g, 'N'), deviceClass: v.class ?? 'DEVELOPMENT_WORKSTATION' }));
  if (cmd === 'revoke') return out({ revoked: revoke(positionals[1], { h }) });
  if (cmd === 'status') {
    let beat = null; try { beat = JSON.parse(fs.readFileSync(path.join(h, 'worker-heartbeat.json'), 'utf8')); } catch { /* none */ }
    const q = queue(); const s = { kci: KCI_VERSION, counts: q.counts(), jobs: q.list().slice(-10), devices: readRegistry(h).devices.map((d) => ({ id: d.id, class: d.deviceClass, revoked: d.revoked })), worker: beat ? { ...beat, online: Date.now() - Date.parse(beat.at) < 120000 } : { online: false } };
    q.close(); return out(s);
  }
  if (cmd === 'verify-evidence') { // needs no config: the registry of this device is the trust anchor
    const res = verifyRaw(fs.readFileSync(v.file, 'utf8'), { registry: readRegistry(h), now: Date.now(), expect: { repo: v.repo, head: v.sha, ...(v.tree ? { tree: v.tree } : {}) }, requiredClasses: String(v.classes ?? '').split(',').filter(Boolean), maxAgeMs: Number(v['max-age-hours'] ?? 24) * 3600e3 });
    out({ decision: res.verdict, schema: SCHEMA_ID, problems: res.problems }); process.exit(res.allow ? 0 : 1);
  }
  const cfg = loadConfig(h);
  if (cmd === 'export') { const prof = profileFor(cfg, v.repo); const r = exportPublic({ repo: v.repo, head: v.sha, profileId: prof.profileId ?? v.repo.split('/')[1], h, ttlMs: v['ttl-hours'] ? Number(v['ttl-hours']) * 3600e3 : undefined }); return out({ exported: true, head: v.sha, result: r.doc.result, classes: r.doc.classes.map((c) => `${c.class}:${c.result}`), expiresAt: r.doc.expiresAt }); }
  if (cmd === 'discover') return out(await discover(cfg));
  if (cmd === 'work') return work(cfg);
  if (cmd === 'gate') return gate(cfg);
  if (cmd === 'select') { const prof = profileFor(cfg, v.repo); const live = liveFor(v.repo, prof); git(prof.localClone, ['fetch', '--quiet', 'origin']); return out(select(changedFiles(prof.localClone, live.baseSha, live.head), prof)); }
  if (cmd === 'report') { const r = postStatus({ repo: v.repo, sha: v.sha, state: v.state, cls: v.class, dryRun: !v.post }); out(r); if (r.mode === 'BLOCKED') process.exitCode = 3; return; }
  console.error('usage: kci <enroll|revoke|discover|work|gate|report|status|select> [options]  (see header of kci.mjs)'); process.exit(2);
}
main().catch((e) => { console.error(`kci: ${e.message}`); process.exit(2); });
