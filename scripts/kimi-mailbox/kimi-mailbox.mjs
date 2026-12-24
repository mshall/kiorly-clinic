#!/usr/bin/env node
// Kimi mailbox runner (W385). One-shot, bounded, idempotent. Reuses the canonical mailbox, notify script and claims table.
// Usage: node scripts/kimi-mailbox/kimi-mailbox.mjs <once|loop|status|pause|unpause|dashboard> [options]
// No tight loops: `once` is one pass; `loop` sleeps minutes between passes and exits after N idle passes (default 3).
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, rmSync, createWriteStream } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as L from './lib.mjs';
import { renderDashboard } from './dashboard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sh = (cwd, cmd, args, opt = {}) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opt });
const trySh = (cwd, cmd, args, opt = {}) => { try { return { ok: true, out: sh(cwd, cmd, args, opt) }; } catch (e) { return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}`, code: e.status }; } };

export function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const nx = argv[i + 1]; if (nx === undefined || nx.startsWith('--')) o[k] = true; else { o[k] = nx; i++; } }
    else o._.push(a);
  }
  return o;
}

export function config(o) {
  const agent = o.agent || 'kimi';
  const repo = resolve(o.repo || process.env.KIORLY_CLINIC_REPO || sh(process.cwd(), 'git', ['rev-parse', '--show-toplevel']).trim());
  const repoName = o['repo-name'] || 'kiorly-clinic';
  const worktrees = resolve(o['worktrees-root'] || join(homedir(), 'Documents/Peraonal/Work/_worktrees', repoName));
  const stateDir = resolve(o['state-dir'] || join(homedir(), '.kiorly-mailbox', agent));
  return {
    agent, repo, repoName, worktrees, stateDir,
    stateFile: join(stateDir, 'state.json'), pauseFile: join(stateDir, 'PAUSE'), logDir: join(stateDir, 'logs'),
    mailboxDir: '_docs/agent-mailbox', handoff: '_docs/LLM_HANDOFF.md',
    publishWt: join(worktrees, `${agent}-mailbox`),
    kimiBin: o['kimi-bin'] || process.env.KIMI_BIN || 'kimi',
    coordinator: o.coordinator || 'claude-coordinator',
    timeoutMin: Number(o['timeout-min'] || 90),
    notify: !o['no-notify'], gh: !o['no-gh'], exec: !o['no-exec'],
    maxTasks: Number(o['max-tasks'] || 1),
    remote: o.remote || 'origin',
  };
}

const log = (...a) => console.error(`[kimi-mailbox ${new Date().toISOString()}]`, ...a);

// ---------- reading the mailbox on origin/main ----------
export function fetchOrigin(c) { sh(c.repo, 'git', ['fetch', '-q', c.remote, 'main']); }
const show = (c, path) => trySh(c.repo, 'git', ['show', `${c.remote}/main:${path}`]).out;
export function listMailbox(c) {
  return sh(c.repo, 'git', ['ls-tree', '--name-only', `${c.remote}/main`, `${c.mailboxDir}/`]).split('\n').filter((p) => p.endsWith('.md')).map((p) => p.slice(c.mailboxDir.length + 1));
}
export function inboundFor(c, names) {
  return names.filter((n) => { const p = L.parseName(n); return p && p.to.toLowerCase() === c.agent.toLowerCase(); }).sort();
}
function ackFiles(c, names) {
  return names.filter((n) => /-ACK-/.test(n)).map((n) => ({ name: n, text: show(c, `${c.mailboxDir}/${n}`) }));
}

// ---------- publishing (git compare-and-swap on origin/main, never force) ----------
function ensurePublishWt(c) {
  if (!existsSync(join(c.publishWt, '.git'))) {
    mkdirSync(dirname(c.publishWt), { recursive: true });
    sh(c.repo, 'git', ['worktree', 'add', '-q', '--detach', '--no-checkout', c.publishWt, `${c.remote}/main`]);
    sh(c.publishWt, 'git', ['sparse-checkout', 'init', '--cone']);
    sh(c.publishWt, 'git', ['sparse-checkout', 'set', c.mailboxDir, '_docs', 'scripts']);
  }
}
/**
 * build(wt, names) returns {message, files:[{path,text}|{path,edit:(old)=>new}]} or {abort:reason}.
 * Runs against the freshest origin/main on every attempt; push is a plain (non-force) push, so a concurrent writer makes it
 * fail and we re-evaluate the predicate against the new state. That is the atomic ownership primitive.
 */
export function publish(c, build, tries = 4) {
  ensurePublishWt(c);
  for (let attempt = 1; attempt <= tries; attempt++) {
    fetchOrigin(c);
    sh(c.publishWt, 'git', ['checkout', '-q', '--detach', '-f', `${c.remote}/main`]);
    const names = listMailbox(c);
    const r = build(c.publishWt, names);
    if (r.abort) return { ok: false, reason: r.abort };
    for (const f of r.files) {
      const abs = join(c.publishWt, f.path);
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, f.edit ? f.edit(existsSync(abs) ? readFileSync(abs, 'utf8') : '') : f.text);
    }
    sh(c.publishWt, 'git', ['add', '--', ...r.files.map((f) => f.path)]);
    if (trySh(c.publishWt, 'git', ['diff', '--cached', '--quiet']).ok) return { ok: true, noop: true, files: [] };
    sh(c.publishWt, 'git', ['-c', `user.name=${c.agent}-runner`, '-c', 'user.email=kimi-runner@users.noreply.github.com', 'commit', '-q', '-m', `${r.message} [skip ci]`]);
    const push = trySh(c.publishWt, 'git', ['push', '-q', c.remote, 'HEAD:main']);
    if (push.ok) return { ok: true, sha: sh(c.publishWt, 'git', ['rev-parse', 'HEAD']).trim(), files: r.files.map((f) => f.path), attempt };
    log(`push rejected (attempt ${attempt}), re-evaluating against new origin/main`);
  }
  return { ok: false, reason: 'push kept failing after retries (concurrent writers); nothing was written' };
}
function notify(c, wt, relFile) {
  if (!c.notify) return 'notify skipped';
  const s = join(wt, 'scripts/mailbox-notify.sh');
  if (!existsSync(s)) return 'notify script missing';
  const r = trySh(wt, 'bash', [s, relFile]);
  return r.ok ? 'event sent' : `notify failed: ${r.out.trim().slice(0, 160)}`;
}

// ---------- state ----------
const stateOf = (c) => L.loadState(c.stateFile);
const save = (c, s) => L.saveState(c.stateFile, s);
const taskRec = (s, t) => (s.tasks[t] ||= { status: 'NEW', steer: [], runs: 0 });

// ---------- worktree for the task ----------
function ensureTaskWt(c, task, sparse) {
  const wt = join(c.worktrees, `${c.agent}-${task.toLowerCase()}`);
  const branch = `${c.agent}/${task.toLowerCase()}`;
  if (!existsSync(join(wt, '.git'))) {
    mkdirSync(dirname(wt), { recursive: true });
    if (sparse.length) {
      sh(c.repo, 'git', ['worktree', 'add', '-q', '--no-checkout', '-b', branch, wt, `${c.remote}/main`]);
      sh(wt, 'git', ['sparse-checkout', 'init', '--cone']);
      sh(wt, 'git', ['sparse-checkout', 'set', ...new Set(['scripts', '_docs/agent-onboarding', ...sparse])]);
      sh(wt, 'git', ['checkout', '-q', branch]);
    } else sh(c.repo, 'git', ['worktree', 'add', '-q', '-b', branch, wt, `${c.remote}/main`]);
  }
  // project-level deny rules (Kimi reads <root>/.kimi-code/local.toml only in a trusted workspace); never committed
  mkdirSync(join(wt, '.kimi-code'), { recursive: true });
  writeFileSync(join(wt, '.kimi-code/local.toml'), L.renderLocalToml());
  const ex = sh(wt, 'git', ['rev-parse', '--git-path', 'info/exclude']).trim();
  const exAbs = resolve(wt, ex);
  mkdirSync(dirname(exAbs), { recursive: true });
  if (!existsSync(exAbs) || !readFileSync(exAbs, 'utf8').includes('.kimi-code/')) appendFileSync(exAbs, '\n.kimi-code/\n');
  return { wt, branch };
}

// ---------- running the agent ----------
function runKimi(c, { wt, prompt, session, logFile, readDirs = [] }) {
  return new Promise((res) => {
    mkdirSync(dirname(logFile), { recursive: true });
    const args = ['-p', '--stdin', '--output-format', 'stream-json', ...readDirs.flatMap((d) => ['--add-dir', d]), ...(session ? ['-S', session] : [])]; // never --auto / --yolo (also incompatible with -p)
    const out = createWriteStream(logFile, { mode: 0o600 });
    const ch = spawn(c.kimiBin, args, { cwd: wt, env: { ...process.env, KIMI_CODE_TRUST_WORKSPACE: '1', KIMI_DISABLE_TELEMETRY: '1' }, stdio: ['pipe', 'pipe', 'pipe'] });
    ch.stdin.end(prompt);
    ch.stdout.pipe(out);
    ch.stderr.on('data', () => {});
    let paused = false, timedOut = false;
    const watch = setInterval(() => { if (existsSync(c.pauseFile) && !paused) { paused = true; ch.kill('SIGINT'); } }, 3000);
    const to = setTimeout(() => { timedOut = true; ch.kill('SIGINT'); }, c.timeoutMin * 60_000);
    ch.on('close', (code, signal) => { clearInterval(watch); clearTimeout(to); out.end(() => res({ code, signal, paused, timedOut })); });
    ch.on('error', (e) => { clearInterval(watch); clearTimeout(to); res({ code: -1, error: e.message }); });
  });
}

function verifyWt(c, wt, branch, task, allowed) {
  const g = (...a) => trySh(wt, 'git', a).out.trim();
  const changed = g('diff', '--name-only', `${c.remote}/main...HEAD`).split('\n').filter(Boolean);
  const dirty = g('status', '--porcelain').split('\n').filter(Boolean);
  const scope = L.scopeCheck(changed, allowed);
  let pr = null;
  if (c.gh) {
    const r = trySh(wt, 'gh', ['pr', 'list', '--repo', 'mshall/kiorly-clinic', '--head', branch, '--state', 'all', '--json', 'number,url,state,headRefOid', '--limit', '1']);
    if (r.ok) { try { pr = JSON.parse(r.out)[0] || null; } catch { /* ignore */ } }
  }
  return { head: g('rev-parse', 'HEAD'), commits: g('log', '--oneline', `${c.remote}/main..HEAD`).split('\n').filter(Boolean), changed, dirty, scope, pr };
}

// ---------- message handlers ----------
async function handleAssign(c, state, name, fm, body) {
  const task = fm.task;
  const rec = taskRec(state, task);
  const paths = (fm.paths || '').split(/[,;]\s*/).map((s) => s.trim()).filter(Boolean);
  const sparse = (fm.sparse || '').split(/[,\s]+/).filter(Boolean);
  const bodySecrets = L.scanSecrets(`${fm.subject}\n${body}`);
  if (bodySecrets.length) { rec.status = 'BLOCKED'; rec.reason = `assignment contains secret pattern(s): ${bodySecrets.join(', ')}`; return { result: 'blocked-secret' }; }
  if (existsSync(c.pauseFile)) return { result: 'deferred-paused', defer: true };

  // 1. claims-check BEFORE claiming (assigner may state `claims-reviewed:` when overlaps are known stale/irrelevant)
  fetchOrigin(c);
  const cc = paths.length ? trySh(c.repo, 'bash', ['scripts/claims-check.sh', ...paths]) : { out: '' };
  const overlaps = L.parseOverlaps(cc.out, `Kimi ${task}`);
  let conflicts = 'none';
  if (overlaps.length && !fm['claims-reviewed']) {
    rec.status = 'BLOCKED'; rec.reason = 'claims overlap, assigner has not reviewed it';
    const rep = L.renderReport({ agent: c.agent, to: c.coordinator, task, kind: 'BLOCKER', subject: `Task ${task} blocked by claims overlap`, inReplyTo: name, body: `Task ${task} not started. claims-check reported ${overlaps.length} overlap(s). Re-send with \`claims-reviewed: <date>\` once the overlap is judged irrelevant, or resolve the claim.\n\n${overlaps.map((l) => `- ${l.slice(0, 200)}`).join('\n')}` });
    const p = publish(c, () => ({ message: `docs(mailbox): kimi blocker ${task}`, files: [{ path: `${c.mailboxDir}/${rep.name}`, text: rep.text }] }));
    if (p.ok) notify(c, c.publishWt, `${c.mailboxDir}/${rep.name}`);
    return { result: 'blocked-claims' };
  }
  if (overlaps.length) conflicts = `${overlaps.length} overlap row(s) reviewed by assigner (${fm['claims-reviewed']})`;

  // 2. atomic claim: ACK file + claims row in ONE non-force push; first writer wins
  const branch = `${c.agent}/${task.toLowerCase()}`;
  const ack = L.renderAck({ agent: c.agent, to: fm.from || c.coordinator, task, repo: 'mshall/kiorly-clinic', branch, paths: paths.join(', '), understood: `${(fm.subject || task).slice(0, 120)}; work only in own worktree, own paths, PR with test evidence, no merge`, conflicts, next: 'worktree, execute, verified report', inReplyTo: name, verified: 'assignment file read from origin/main; claims-check run; secret scan clean' });
  const ackScan = L.scanSecrets(ack.text); if (ackScan.length) return { result: 'blocked-secret' };
  const row = L.claimRow({ owner: `Kimi ${task} (runner ${c.agent})`, area: `${(fm.subject || task).slice(0, 140)} (assigned by ${fm.from || '?'} via mailbox ${name})`, paths: paths.join(', ') || 'none', branch: `${branch}`, status: `ACTIVE ${new Date().toISOString().slice(0, 10)}: claimed by runner, executing` });
  let foreign = null;
  const p = publish(c, (wt, names) => {
    const acks = ackFiles(c, names);
    foreign = L.findForeignAck(acks, task, c.agent);
    if (foreign) return { abort: `task already claimed by another agent (${foreign})` };
    if (L.findOwnAck(acks, task, c.agent)) return { abort: 'own' };
    return { message: `docs(mailbox): ${c.agent} ack and claim ${task}`, files: [{ path: `${c.mailboxDir}/${ack.name}`, text: ack.text }, { path: c.handoff, edit: (t) => L.insertClaimRow(t, row, `Kimi ${task} (runner ${c.agent})`).text }] };
  });
  if (!p.ok && p.reason === 'own') { /* replay after crash: ack exists, continue */ }
  else if (!p.ok) { rec.status = 'LOST_CLAIM'; rec.reason = p.reason; return { result: foreign ? 'lost-claim' : 'publish-failed' }; }
  else { rec.ackFile = ack.name; rec.ackSha = p.sha; log(`ACK+claim pushed ${p.sha.slice(0, 8)}; ${notify(c, c.publishWt, `${c.mailboxDir}/${ack.name}`)}`); }

  // 3. worktree + execution
  rec.status = 'IN_PROGRESS'; rec.assignedBy = fm.from; rec.assignFile = name; rec.paths = paths; rec.subject = fm.subject; rec.startedAt = new Date().toISOString();
  const { wt, branch: br } = ensureTaskWt(c, task, sparse);
  rec.worktree = wt; rec.branch = br; rec.readDirs = (fm['read-dirs'] || '').split(/[,\s]+/).filter((d) => d.startsWith('/')); save(c, state);
  if (!c.exec) { rec.status = 'ACKED_NOT_EXECUTED'; return { result: 'acked' }; }
  return execute(c, state, task, { body, redirect: null });
}

async function execute(c, state, task, { body, redirect }) {
  const rec = taskRec(state, task);
  const prompt = L.buildPrompt({ task, branch: rec.branch, paths: (rec.paths || []).join(', '), body: body || rec.body || '', steer: rec.steer, redirect, worktree: rec.worktree });
  rec.body = body || rec.body;
  rec.runs += 1;
  const logFile = join(c.logDir, `${task}-run${rec.runs}.jsonl`);
  rec.status = 'IN_PROGRESS'; rec.lastRunLog = logFile; save(c, state);
  const r = await runKimi(c, { wt: rec.worktree, prompt, session: rec.session && rec.runs > 1 ? rec.session : undefined, logFile, readDirs: rec.readDirs || [] });
  const sum = L.summarizeStream(existsSync(logFile) ? readFileSync(logFile, 'utf8') : '');
  if (sum.sessionId) rec.session = sum.sessionId;
  rec.lastExit = { code: r.code, signal: r.signal || null, paused: !!r.paused, timedOut: !!r.timedOut, tools: sum.toolCalls };
  const v = verifyWt(c, rec.worktree, rec.branch, task, rec.paths || []);
  rec.verified = { head: v.head, commits: v.commits.length, changed: v.changed, outside: v.scope.outside, dirty: v.dirty.length, pr: v.pr && { number: v.pr.number, url: v.pr.url, state: v.pr.state } };
  rec.status = r.paused ? 'PAUSED' : r.timedOut ? 'TIMED_OUT' : r.code === 0 ? (v.pr ? 'UNDER_REVIEW' : 'IMPLEMENTED_NO_PR') : 'FAILED';
  if (v.scope.outside.length) rec.status = 'SCOPE_VIOLATION';
  save(c, state);
  const final = L.scrub((sum.final || '(no final message)').slice(0, 1800));
  const rep = L.renderReport({ agent: c.agent, to: c.coordinator, task, kind: 'REPORT', seq: rec.runs, subject: `Task ${task} ${rec.status}`, inReplyTo: rec.assignFile,
    body: `Runner-verified facts (read from git/gh by the runner, not taken from the model):\n\n- status: **${rec.status}**\n- branch: \`${rec.branch}\`, head \`${v.head.slice(0, 12)}\`, commits ahead of origin/main: ${v.commits.length}\n- changed paths (${v.changed.length}): ${v.changed.map((p) => `\`${p}\``).join(', ') || 'none'}\n- outside owned paths: ${v.scope.outside.length ? v.scope.outside.map((p) => `\`${p}\``).join(', ') : 'none'}\n- uncommitted entries: ${v.dirty.length}\n- PR: ${v.pr ? `${v.pr.url} (${v.pr.state}, head ${String(v.pr.headRefOid || '').slice(0, 12)})` : 'none found'}\n- agent exit: code ${r.code}${r.paused ? ', paused by local PAUSE' : ''}${r.timedOut ? ', timed out' : ''}; tool calls: ${sum.toolCalls}; model client ${sum.version || '?'}\n- session: \`${rec.session || 'n/a'}\` (live view: \`kimi vis ${rec.session || '<id>'}\`; resume: \`kimi -S ${rec.session || '<id>'}\` in the worktree)\n\nAgent final message${final.ok ? '' : ' (withheld by secret guard)'}:\n\n> ${final.text.replace(/\n/g, '\n> ')}\n\nThe coordinator verifies diff, tests and CI independently before acceptance; nothing here is a merge or deploy claim.` });
  if (L.scanSecrets(rep.text).length) return { result: 'report-withheld-secret' };
  const p = publish(c, () => ({ message: `docs(mailbox): ${c.agent} report ${task}`, files: [{ path: `${c.mailboxDir}/${rep.name}`, text: rep.text }] }));
  if (p.ok) { rec.reportFile = rep.name; log(`report pushed; ${notify(c, c.publishWt, `${c.mailboxDir}/${rep.name}`)}`); } else log(`report not published: ${p.reason}`);
  return { result: rec.status.toLowerCase() };
}

async function handleControl(c, state, kind, fm, body) {
  const rec = taskRec(state, fm.task);
  const text = L.scrub(body.trim().slice(0, 4000));
  if (!text.ok) return { result: 'blocked-secret' };
  if (kind === 'steer') { rec.steer.push(text.text); return rec.worktree && rec.session && rec.status !== 'IN_PROGRESS' ? execute(c, state, fm.task, { body: rec.body, redirect: null }).then((r) => ({ result: `steer->${r.result}` })) : { result: 'steer-queued' }; }
  if (kind === 'redirect') { rec.steer = []; rec.status = rec.worktree ? rec.status : 'NEW'; return rec.worktree ? execute(c, state, fm.task, { body: rec.body, redirect: text.text }).then((r) => ({ result: `redirect->${r.result}` })) : { result: 'redirect-before-claim' }; }
  if (kind === 'pause') { rec.status = 'PAUSED'; writeFileSync(c.pauseFile, `${fm.task}\n`); return { result: 'paused' }; }
  if (kind === 'resume') { if (existsSync(c.pauseFile)) rmSync(c.pauseFile); if (rec.worktree) return execute(c, state, fm.task, { body: rec.body, redirect: null }).then((r) => ({ result: `resume->${r.result}` })); return { result: 'resume-noop' }; }
  if (kind === 'cancel') { rec.status = 'CANCELLED'; return { result: 'cancelled' }; }
  return { result: 'ignored' };
}

export async function once(c) {
  mkdirSync(c.stateDir, { recursive: true });
  fetchOrigin(c);
  const state = stateOf(c);
  const names = listMailbox(c);
  const inbound = inboundFor(c, names);
  let handled = 0, work = 0;
  for (const name of inbound) {
    if (L.alreadyProcessed(state, name)) continue;
    const text = show(c, `${c.mailboxDir}/${name}`);
    const { fm, body } = L.parseFrontMatter(text);
    const k = L.classify(name, fm, c.agent);
    if (k.kind === 'info' || k.kind === 'invalid') { L.markProcessed(state, name, `${k.kind}: ${k.reason}`); save(c, state); continue; }
    if (k.kind === 'assign' && taskRec(state, k.task).status === 'CANCELLED') { L.markProcessed(state, name, 'cancelled'); save(c, state); continue; }
    if (work >= c.maxTasks) { log(`max-tasks ${c.maxTasks} reached; ${name} stays queued`); break; }
    log(`processing ${name} (${k.kind} ${k.task})`);
    const r = k.kind === 'assign' ? await handleAssign(c, state, name, fm, body) : await handleControl(c, state, k.kind, fm, body);
    if (r.defer) { log(`deferred: ${r.result}`); continue; }
    L.markProcessed(state, name, r.result); save(c, state);
    handled++; if (k.kind === 'assign' || /->/.test(r.result)) work++;
  }
  return { inbound: inbound.length, handled };
}

function writeDashboard(c) {
  const state = stateOf(c);
  const names = listMailbox(c);
  const mb = names.filter((n) => /-kimi-to-|-to-kimi/.test(n)).slice(-25).map((n) => ({ name: n, ...L.parseFrontMatter(show(c, `${c.mailboxDir}/${n}`)).fm }));
  const html = renderDashboard({ agent: c.agent, state, mailbox: mb, paused: existsSync(c.pauseFile), generatedAt: new Date().toISOString() });
  const f = join(c.stateDir, 'dashboard.html'); mkdirSync(c.stateDir, { recursive: true }); writeFileSync(f, html); return f;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const cmd = o._[0] || 'once';
  const c = config(o);
  if (cmd === 'pause') { mkdirSync(c.stateDir, { recursive: true }); writeFileSync(c.pauseFile, 'manual\n'); console.log(`paused: ${c.pauseFile}`); return; }
  if (cmd === 'unpause') { rmSync(c.pauseFile, { force: true }); console.log('unpaused'); return; }
  if (cmd === 'status') { const s = stateOf(c); console.log(JSON.stringify({ paused: existsSync(c.pauseFile), tasks: Object.fromEntries(Object.entries(s.tasks).map(([k, v]) => [k, { status: v.status, branch: v.branch, session: v.session, pr: v.verified?.pr?.url }])), processed: Object.keys(s.processed).length }, null, 2)); return; }
  if (cmd === 'dashboard') { fetchOrigin(c); console.log(writeDashboard(c)); return; }
  if (cmd === 'once') { const r = await once(c); console.log(JSON.stringify(r)); writeDashboard(c); return; }
  if (cmd === 'loop') {
    const interval = Number(o['interval-min'] || 15), maxIdle = Number(o['max-idle'] || 3), maxCycles = Number(o['max-cycles'] || 12);
    let idle = 0;
    for (let i = 0; i < maxCycles && idle < maxIdle; i++) {
      const r = await once(c); writeDashboard(c);
      idle = r.handled ? 0 : idle + 1;
      if (idle < maxIdle && i < maxCycles - 1) await new Promise((res) => setTimeout(res, interval * 60_000));
    }
    log(`loop finished (idle cycles ${idle})`); return;
  }
  console.error('usage: kimi-mailbox.mjs <once|loop|status|pause|unpause|dashboard> [--repo P] [--agent kimi] [--state-dir D] [--worktrees-root D] [--no-exec] [--no-notify] [--no-gh] [--max-tasks 1] [--timeout-min 90]');
  process.exit(2);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.stack || e); process.exit(1); });
