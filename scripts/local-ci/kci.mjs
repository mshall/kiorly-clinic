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
//   status --repo R --sha S [--post]     sanitized commit statuses for the exact tested commit (dry run unless --post and a status credential)
//   merge --repo R --pr N [--execute]    governed merge: gate + plan; dry run by default, real merge disabled by policy (no unattended mode)
//   status                               queue, devices, worker heartbeat
//   select --repo R --pr N               show the affected selection for a PR
//   requeue --repo R --sha S             FAILED/ERROR jobs for that exact head back to QUEUED (attempts kept; evidence and gate untouched)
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
import { exportPublic, verifyRaw, readPublic, SCHEMA_ID } from './lib/sanitized.mjs';
import { evaluateGate } from './lib/livegate.mjs';
import { planMerge, executeMerge } from './lib/merge.mjs';
import { statusesFromEvidence, publishPayloads } from './lib/reporter.mjs';
import { prState, approvalCount, ghRun } from './lib/github.mjs';

const { positionals, values: v } = parseArgs({ allowPositionals: true, options: {
  repo: { type: 'string' }, branch: { type: 'string' }, pr: { type: 'string' }, sha: { type: 'string' }, class: { type: 'string' }, state: { type: 'string' },
  label: { type: 'string' }, file: { type: 'string' }, classes: { type: 'string' }, tree: { type: 'string' }, 'ttl-hours': { type: 'string' }, post: { type: 'boolean' }, execute: { type: 'boolean' }, 'max-jobs': { type: 'string' }, 'max-age-hours': { type: 'string' }, loop: { type: 'boolean' }, json: { type: 'boolean' },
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

async function gate(cfg) {
  const { res, live, required } = evaluateGate({ cfg, repo: v.repo, pr: v.pr, branch: v.branch, h });
  out({ decision: res.allow ? 'ALLOW' : 'DENY', repo: v.repo, ...(v.branch ? { branch: v.branch } : { pr: Number(v.pr) }), head: live?.head?.slice(0, 8) ?? null, required, problems: res.problems });
  process.exit(res.allow ? 0 : 1);
}

// `kci status --repo R --sha S [--post]`: publish sanitized commit statuses for the exact tested commit (dry run unless --post).
function statusPublish(cfg) {
  const prof = profileFor(cfg, v.repo); const { raw } = readPublic(v.repo, v.sha, h);
  let doc = null; try { doc = raw ? JSON.parse(raw) : null; } catch { doc = null; }
  const { verdict, payloads } = statusesFromEvidence({ doc, repo: v.repo, sha: v.sha, registry: readRegistry(h), now: Date.now(), requiredClasses: prof.required ?? [], maxAgeMs: (cfg.maxEvidenceAgeHours ?? 24) * 3600e3 });
  const r = publishPayloads({ repo: v.repo, sha: v.sha, payloads, dryRun: !v.post });
  out({ ...r, evidence: verdict.verdict, problems: verdict.problems }); if (r.mode === 'BLOCKED') process.exitCode = 3;
}

// `kci merge --repo R --pr N [--execute]`: governed merge. Dry run by default; real merging is disabled by policy (see lib/merge.mjs).
async function mergeCmd(cfg) {
  const prof = profileFor(cfg, v.repo); const gateRes = evaluateGate({ cfg, repo: v.repo, pr: v.pr, h });
  let state = null; let approvals = null;
  try { state = prState(v.repo, Number(v.pr)); approvals = approvalCount(v.repo, Number(v.pr), state.author); } catch { /* unreadable: the plan denies */ }
  const plan = planMerge({ repo: v.repo, pr: Number(v.pr), gate: gateRes, state, approvals, prof });
  const res = executeMerge({ plan, prof, execute: !!v.execute, isTTY: !!process.stdin.isTTY, confirm: (q) => { process.stdout.write(q); const b = Buffer.alloc(64); const n = fs.readSync(0, b, 0, 64, null); return b.toString('utf8', 0, n).trim(); }, run: (a, env) => ghRun(a, env) });
  out(res); process.exit(res.mode === 'DRY_RUN' || res.merged ? 0 : res.mode === 'BLOCKED' || res.mode === 'DISABLED' ? 3 : 1);
}

async function main() {
  if (cmd === 'enroll') return out(enroll({ h, label: v.label ?? os.hostname().split('.')[0].replace(/\d+/g, 'N'), deviceClass: v.class ?? 'DEVELOPMENT_WORKSTATION' }));
  if (cmd === 'revoke') return out({ revoked: revoke(positionals[1], { h }) });
  if (cmd === 'status' && !v.repo) {
    let beat = null; try { beat = JSON.parse(fs.readFileSync(path.join(h, 'worker-heartbeat.json'), 'utf8')); } catch { /* none */ }
    const q = queue(); const s = { kci: KCI_VERSION, counts: q.counts(), jobs: q.list().slice(-10), devices: readRegistry(h).devices.map((d) => ({ id: d.id, class: d.deviceClass, revoked: d.revoked })), worker: beat ? { ...beat, online: Date.now() - Date.parse(beat.at) < 120000 } : { online: false } };
    q.close(); return out(s);
  }
  if (cmd === 'verify-evidence') { // needs no config: the registry of this device is the trust anchor
    const res = verifyRaw(fs.readFileSync(v.file, 'utf8'), { registry: readRegistry(h), now: Date.now(), expect: { repo: v.repo, head: v.sha, ...(v.tree ? { tree: v.tree } : {}) }, requiredClasses: String(v.classes ?? '').split(',').filter(Boolean), maxAgeMs: Number(v['max-age-hours'] ?? 24) * 3600e3 });
    out({ decision: res.verdict, schema: SCHEMA_ID, problems: res.problems }); process.exit(res.allow ? 0 : 1);
  }
  if (cmd === 'requeue') { // queue-only operator action: no device config, no evidence read/write, no gate call
    const repo = String(v.repo ?? '').trim(); const sha = String(v.sha ?? '').trim().toLowerCase();
    if (!repo || !sha) { console.error('requeue needs --repo R --sha S'); process.exit(2); }
    if (!isSha(sha)) { console.error('requeue --sha must be a 40-hex commit sha'); process.exit(2); }
    const q = queue();
    try {
      const res = q.requeue(repo, sha, Date.now());
      const jobs = q.list().filter((j) => j.repo === repo && j.head_sha === sha).map((j) => ({ id: j.id, kind: j.kind, pr: j.pr, state: j.state, attempts: j.attempts }));
      out({ repo, sha, ...res, ...(res.requeued === 0 ? { reason: 'NO_REQUEUEABLE_JOB' } : {}), jobs });
      if (res.requeued === 0) process.exitCode = 1;
    } finally { q.close(); }
    return;
  }
  const cfg = loadConfig(h);
  if (cmd === 'export') { const prof = profileFor(cfg, v.repo); const r = exportPublic({ repo: v.repo, head: v.sha, profileId: prof.profileId ?? v.repo.split('/')[1], h, ttlMs: v['ttl-hours'] ? Number(v['ttl-hours']) * 3600e3 : undefined }); return out({ exported: true, head: v.sha, result: r.doc.result, classes: r.doc.classes.map((c) => `${c.class}:${c.result}`), expiresAt: r.doc.expiresAt }); }
  if (cmd === 'discover') return out(await discover(cfg));
  if (cmd === 'work') return work(cfg);
  if (cmd === 'gate') return gate(cfg);
  if (cmd === 'status') return statusPublish(cfg);
  if (cmd === 'merge') return mergeCmd(cfg);
  if (cmd === 'select') { const prof = profileFor(cfg, v.repo); const live = liveFor(v.repo, prof); git(prof.localClone, ['fetch', '--quiet', 'origin']); return out(select(changedFiles(prof.localClone, live.baseSha, live.head), prof)); }
  if (cmd === 'report') { const r = postStatus({ repo: v.repo, sha: v.sha, state: v.state, cls: v.class, dryRun: !v.post }); out(r); if (r.mode === 'BLOCKED') process.exitCode = 3; return; }
  console.error('usage: kci <enroll|revoke|discover|work|gate|report|requeue|status|select> [options]  (see header of kci.mjs)'); process.exit(2);
}
main().catch((e) => { console.error(`kci: ${e.message}`); process.exit(2); });
