// Runs ONE leased job: exact-SHA worktree, merge-tree identity, affected selection, steps (cheap first, nice'd, scrubbed env,
// timeouts, cancel and lease-loss abort), signed evidence per class, worktree removed. No network access is needed after the fetch.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { git, sh, sha256, isSha, KCI_VERSION } from './util.mjs';
import { select } from './affected.mjs';
import { configVersion } from './config.mjs';
import { signRecord, writeEvidence, evidencePath } from './evidence.mjs';

export function prepareWorktree({ clone, wtRoot, repoName, sha }) {
  if (!isSha(sha)) throw new Error('refusing a non-SHA ref: only exact 40-hex commits are checked out');
  const dir = path.join(wtRoot, repoName, `localci-${sha.slice(0, 12)}`);
  if (fs.existsSync(dir)) { git(clone, ['worktree', 'remove', '--force', dir]); fs.rmSync(dir, { recursive: true, force: true }); git(clone, ['worktree', 'prune']); }
  if (git(clone, ['cat-file', '-e', `${sha}^{commit}`]).status !== 0) git(clone, ['fetch', '--quiet', 'origin', sha]);
  if (git(clone, ['cat-file', '-e', `${sha}^{commit}`]).status !== 0) throw new Error(`commit ${sha.slice(0, 8)} not available after fetch`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const r = git(clone, ['worktree', 'add', '--detach', dir, sha]);
  if (r.status !== 0) throw new Error(`worktree add failed: ${r.stderr.split('\n')[0]}`);
  const head = git(dir, ['rev-parse', 'HEAD']).stdout.trim();
  if (head !== sha) throw new Error(`checked-out HEAD ${head.slice(0, 8)} is not the requested ${sha.slice(0, 8)}`);
  return dir;
}
export function removeWorktree(clone, dir) { git(clone, ['worktree', 'remove', '--force', dir]); fs.rmSync(dir, { recursive: true, force: true }); git(clone, ['worktree', 'prune']); }

/** Tree id of the merge of base and head (what would land). null when the merge conflicts or objects are missing. */
export function mergeTreeOf(clone, base, head) {
  const r = git(clone, ['merge-tree', '--write-tree', base, head]);
  return r.status === 0 ? r.stdout.split('\n')[0].trim() : null;
}
export const changedFiles = (clone, base, head) => { const r = git(clone, ['diff', '--name-only', '--no-renames', `${base}...${head}`]); return r.status === 0 ? r.stdout.split('\n').filter(Boolean) : null; };

export function toolchain(profile) {
  const ver = (c, a) => { const r = sh(c, a); return r.status === 0 ? (r.stdout || r.stderr).trim().split('\n')[0] : null; };
  const tools = { node: process.version, git: ver('git', ['--version']), platform: `${os.platform()}-${os.arch()}` };
  for (const t of profile.toolchain ?? []) {
    const w = sh('which', [t]); const bin = w.status === 0 ? w.stdout.trim() : null;
    tools[t] = bin ? { version: ver(t, ['--version']) ?? ver(t, ['version']), sha256: sha256(fs.readFileSync(bin)) } : null;
  }
  return tools;
}

const scrubbedEnv = (profile, artifactDir, jobHome) => ({
  PATH: process.env.PATH, LANG: 'C.UTF-8', CI: '1', KCI: '1', HOME: profile.passHome ? os.homedir() : jobHome, TMPDIR: jobHome,
  ...Object.fromEntries(Object.entries(profile.env ?? {}).map(([k, v]) => [k, String(v).replaceAll('{artifactDir}', artifactDir)])),
});

function runStep({ step, cwd, env, logFile, shouldAbort }) {
  return new Promise((resolve) => {
    const t0 = Date.now(); const fd = fs.openSync(logFile, 'w', 0o600);
    const child = spawn('nice', ['-n', '10', ...step.argv], { cwd, env, stdio: ['ignore', fd, fd], detached: true });
    let done = false; let why = null;
    const kill = (r) => { why ??= r; try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } };
    const timer = setTimeout(() => kill('TIMEOUT'), (step.timeoutSec ?? 1800) * 1000);
    const watch = setInterval(() => { if (shouldAbort()) kill('ABORTED'); }, 2000);
    const end = (status, exit) => { if (done) return; done = true; clearTimeout(timer); clearInterval(watch); fs.closeSync(fd); resolve({ status, exit, ms: Date.now() - t0 }); };
    child.on('error', () => end('ERROR', 127));
    child.on('close', (code) => end(why ?? (code === 0 ? 'PASS' : 'FAIL'), code));
  });
}

/** job: row from Queue.lease. Returns { state:'PASSED'|'FAILED'|'ERROR'|'CANCELLED', classes:[...] } and has written signed evidence. */
export async function runJob({ job, profile, queue, owner, h, wtRoot, deviceId, ttlMs = 120000, log = () => {} }) {
  const repoName = job.repo.split('/')[1]; const clone = profile.localClone;
  const startedAt = new Date().toISOString(); let aborted = false;
  const beat = setInterval(() => { if (!queue.heartbeat(job.id, owner, ttlMs) || queue.isCancelled(job.id)) aborted = true; }, Math.max(1000, ttlMs / 4));
  let dir = null; const results = [];
  try {
    git(clone, ['fetch', '--quiet', 'origin']);
    dir = prepareWorktree({ clone, wtRoot, repoName, sha: job.head_sha });
    const base = job.base_sha || '';
    const mergeTree = base ? mergeTreeOf(clone, base, job.head_sha) : git(dir, ['rev-parse', 'HEAD^{tree}']).stdout.trim();
    const changed = base ? changedFiles(clone, base, job.head_sha) : null;
    const sel = mergeTree ? select(changed, profile) : { mode: 'full', classes: profile.required ?? [], reason: 'merge conflict' };
    log(`job ${job.id}: ${job.repo} ${job.head_sha.slice(0, 8)} select=${sel.mode} classes=${sel.classes.join(',')} (${sel.reason})`);
    const cfgV = configVersion(profile); const tc = toolchain(profile);
    for (const cls of sel.classes) {
      const art = path.dirname(evidencePath(job.repo, job.head_sha, cls, h)); const artDir = path.join(art, cls);
      fs.rmSync(artDir, { recursive: true, force: true }); fs.mkdirSync(artDir, { recursive: true, mode: 0o700 });
      const jobHome = path.join(artDir, '.home'); fs.mkdirSync(jobHome, { recursive: true, mode: 0o700 });
      const steps = [...(profile.classes?.[cls]?.steps ?? [])].sort((a, b) => (a.cost ?? 5) - (b.cost ?? 5));
      const recSteps = []; const t0 = new Date().toISOString();
      if (!mergeTree) recSteps.push({ name: 'merge tree', status: 'FAIL', ms: 0, exit: 1 });
      else if (steps.length === 0) recSteps.push({ name: 'class has no steps in the profile', status: 'FAIL', ms: 0, exit: 1 });
      for (const step of mergeTree ? steps : []) {
        if (recSteps.some((s) => s.status !== 'PASS') && !step.always) { recSteps.push({ name: step.name, status: 'NOT_RUN', ms: 0, exit: null }); continue; }
        const r = await runStep({ step, cwd: dir, env: scrubbedEnv(profile, artDir, jobHome), logFile: path.join(artDir, `${step.name.replace(/\W+/g, '_')}.log`), shouldAbort: () => aborted });
        recSteps.push({ name: step.name, status: r.status, ms: r.ms, exit: r.exit });
        if (r.status === 'ABORTED') break;
      }
      fs.rmSync(jobHome, { recursive: true, force: true });
      if (aborted) { queue.finish(job.id, owner, 'ERROR', { reason: 'aborted' }); return { state: 'CANCELLED', classes: results }; }
      const treeClean = git(dir, ['status', '--porcelain']).stdout.trim() === '';
      const checksums = {};
      for (const f of fs.readdirSync(artDir)) checksums[`${cls}/${f}`] = sha256(fs.readFileSync(path.join(artDir, f)));
      const ok = recSteps.length > 0 && recSteps.every((s) => s.status === 'PASS') && !!mergeTree;
      const rec = signRecord({
        schema: 1, kciVersion: KCI_VERSION, repo: job.repo, kind: job.kind, pr: job.pr, head: job.head_sha, base, mergeTree, class: cls,
        selected: sel.classes, selectMode: sel.mode, configVersion: cfgV, toolchain: tc,
        worker: { deviceClass: profile.deviceClass ?? 'DEVELOPMENT_WORKSTATION', os: `${os.platform()}-${os.release().split('.')[0]}`, arch: os.arch(), cpus: os.cpus().length },
        steps: recSteps, result: ok ? 'PASSED' : 'FAILED', treeClean, startedAt: t0, finishedAt: new Date().toISOString(), checksums,
      }, deviceId, h);
      writeEvidence(rec, h); results.push({ cls, result: rec.result });
    }
    const state = results.length > 0 && results.every((r) => r.result === 'PASSED') ? 'PASSED' : 'FAILED';
    queue.finish(job.id, owner, state, { classes: results });
    return { state, classes: results };
  } catch (e) {
    queue.finish(job.id, owner, 'ERROR', { error: String(e.message).slice(0, 200) });
    return { state: 'ERROR', error: e.message, classes: results };
  } finally {
    clearInterval(beat);
    if (dir) removeWorktree(clone, dir);
  }
}
