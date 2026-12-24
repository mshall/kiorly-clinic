// Kimi mailbox bridge: pure, side-effect-free helpers (W385). Model-neutral: nothing here knows Kimi;
// the agent name is a parameter. Reuses the existing mailbox file naming, front matter and claims table.
import { writeFileSync, renameSync, readFileSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

export const KINDS = ['assign', 'steer', 'redirect', 'pause', 'resume', 'cancel'];

/** Split a mailbox file into front matter (flat key: value) and body. */
export function parseFrontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { fm: {}, body: text };
  const fm = {};
  for (const line of m[1].split(/\r?\n/)) {
    const k = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (k) fm[k[1].toLowerCase()] = k[2].trim();
  }
  return { fm, body: m[2] };
}

/** `<UTC yyyymmddThhmmZ>-<from>-to-<to>[-SUFFIX].md` */
export function parseName(name) {
  const m = /^(\d{8}T\d{4}Z)-(.+?)-to-([A-Za-z0-9_]+)(?:-(.*))?\.md$/.exec(name);
  return m ? { ts: m[1], from: m[2], to: m[3], suffix: m[4] || '' } : null;
}

const list = (v) => String(v || '').split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);

/** Exact-token addressing (the shell watcher matches loosely; here `all` inside a word never matches). */
export function isForAgent(name, fm, agent) {
  const a = agent.toLowerCase();
  const n = parseName(name);
  const to = list(fm.to);
  if (n && (n.to.toLowerCase() === a || n.to.toLowerCase() === 'all')) return true;
  return to.includes(a) || to.includes('all') || list(fm.cc).includes(a);
}

/** Direct addressing only (cc and `all` never trigger work, only an explicit to=agent does). */
export function isDirectTo(name, fm, agent) {
  const a = agent.toLowerCase();
  const n = parseName(name);
  return (n && n.to.toLowerCase() === a) || list(fm.to).includes(a);
}

/**
 * Classify a message addressed to the agent.
 * Task messages: front matter `task: <ID>` and `command: assign|steer|redirect|pause|resume|cancel`
 * (default assign when type is REQUEST). Everything else is INFO (read, never executed).
 */
export function classify(name, fm, agent) {
  if (!isDirectTo(name, fm, agent)) return { kind: 'info', reason: 'not directly addressed' };
  const task = (fm.task || '').trim();
  const type = (fm.type || '').toUpperCase();
  if (!task) return { kind: 'info', reason: 'no task id' };
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(task)) return { kind: 'invalid', reason: 'bad task id' };
  let cmd = (fm.command || '').toLowerCase();
  if (!cmd && type === 'REQUEST') cmd = 'assign';
  if (!KINDS.includes(cmd)) return { kind: 'info', reason: `no command (type ${type || 'none'})` };
  if (cmd === 'assign' && type !== 'REQUEST') return { kind: 'invalid', reason: 'assign must be type REQUEST' };
  return { kind: cmd, task };
}

// ---- secret guard: nothing matching these ever leaves in a mailbox file, report or dashboard ----
const SECRET_PATTERNS = [
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['github-token', /\bgh[pousr]_[A-Za-z0-9]{20,}\b/],
  ['aws-access-key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['api-key-sk', /\bsk-[A-Za-z0-9_-]{20,}\b/],
  ['jwt', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ['bearer-or-token-assignment', /\b(bearer|token|secret|password|api[_-]?key)\b\s*[:=]\s*["']?[A-Za-z0-9._~+\/-]{16,}/i],
  ['url-token-fragment', /[#?&]token=[A-Za-z0-9._~-]{8,}/i],
];
/** Returns the NAMES of matched patterns only (never the matched text). */
export function scanSecrets(text) {
  return SECRET_PATTERNS.filter(([, re]) => re.test(text)).map(([n]) => n);
}
export function scrub(text) {
  const hits = scanSecrets(text);
  return hits.length ? { ok: false, hits, text: `[withheld: secret pattern(s) ${hits.join(', ')}]` } : { ok: true, hits, text };
}

// ---- durable state (atomic write, mode 600, outside the repo) ----
export function emptyState() { return { version: 1, processed: {}, tasks: {} }; }
export function loadState(file) {
  if (!existsSync(file)) return emptyState();
  const s = JSON.parse(readFileSync(file, 'utf8'));
  return { ...emptyState(), ...s, processed: s.processed || {}, tasks: s.tasks || {} };
}
export function saveState(file, state) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  renameSync(tmp, file);
  chmodSync(file, 0o600);
}

/** Idempotency: a message file is processed at most once per agent state, whatever the replay. */
export function alreadyProcessed(state, fileName) { return Boolean(state.processed[fileName]); }
export function markProcessed(state, fileName, result, at = new Date().toISOString()) {
  state.processed[fileName] = { at, result };
  return state;
}

// ---- mailbox file rendering ----
export function utcStamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}Z`;
}
export function renderMessage({ from, to, cc = '', type, subject, task = '', command = '', paths = '', inReplyTo = '', body }) {
  const head = [`from: ${from}`, `to: ${to}`, cc && `cc: ${cc}`, `type: ${type}`, `subject: ${subject}`, task && `task: ${task}`, command && `command: ${command}`, paths && `paths: ${paths}`, inReplyTo && `in-reply-to: ${inReplyTo}`].filter(Boolean);
  return `---\n${head.join('\n')}\n---\n\n${body.trim()}\n`;
}
/** ACK in the canonical shape from 16-AGENT-HANDOFF-PROTOCOL (ACK | agent | UTC | task | repo+branch | paths | understood | conflicts | next milestone). */
export function renderAck({ agent, to, task, repo, branch, paths, understood, conflicts, next, inReplyTo, verified, now = new Date() }) {
  const line = `ACK | ${agent} | ${now.toISOString()} | ${task} | ${repo} ${branch} | ${paths || 'none declared'} | ${understood} | ${conflicts || 'none'} | ${next}`;
  const body = `${line}\n\n- Verified by this runner at ack time: ${verified}\n- Receipt was produced by the automated mailbox runner reading the assignment file; it is not a human relay.\n- Ownership: first-writer-wins on origin/main (git compare-and-swap); this file is the claim record for task ${task}.`;
  const fm = { from: agent, to, type: 'ANSWER', subject: `ACK ${task}`, task, command: 'ack', paths, inReplyTo };
  return { name: `${utcStamp(now)}-${agent}-to-${to}-ACK-${task}.md`, text: renderMessage({ ...fm, body }) };
}
export function renderReport({ agent, to, task, kind, subject, body, inReplyTo, seq = 0, now = new Date() }) {
  return { name: `${utcStamp(now)}-${agent}-to-${to}-${kind}-${task}${seq > 1 ? `-r${seq}` : ''}.md`, text: renderMessage({ from: agent, to, type: 'FYI', subject, task, command: kind.toLowerCase(), inReplyTo, body }) };
}

// ---- claims table ----
/** Insert one row directly under the table header (same placement the other agents use). Idempotent per owner key. */
export function insertClaimRow(handoffText, row, ownerKey) {
  if (ownerKey && handoffText.includes(`| ${ownerKey} |`)) return { text: handoffText, inserted: false };
  const lines = handoffText.split('\n');
  const i = lines.findIndex((l) => l.startsWith('| Agent | Area'));
  if (i < 0) throw new Error('claims table header not found');
  let at = i + 1;
  if (/^\|\s*-/.test(lines[at] || '')) at += 1;
  lines.splice(at, 0, row);
  return { text: lines.join('\n'), inserted: true };
}
export function claimRow({ owner, area, paths, branch, status }) {
  const cell = (s) => String(s).replace(/\|/g, '/').replace(/\n/g, ' ');
  return `| ${cell(owner)} | ${cell(area)} | ${cell(paths)} | ${cell(branch)} | none | ${cell(status)} |`;
}
/** Parse OVERLAP lines from scripts/claims-check.sh output. Returns owners of rows that overlap. */
export function parseOverlaps(out, ownerKey) {
  return out.split('\n').filter((l) => l.startsWith('OVERLAP')).filter((l) => !ownerKey || !l.includes(ownerKey));
}

// ---- first-writer-wins detection over origin/main mailbox files ----
/** files: [{name, text}] of the mailbox dir on origin/main. Returns the foreign ACK (another agent) for a task, if any. */
export function findForeignAck(files, task, agent) {
  for (const f of files) {
    const { fm } = parseFrontMatter(f.text);
    if ((fm.task || '') === task && (fm.command || '') === 'ack' && (fm.from || '').toLowerCase() !== agent.toLowerCase()) return f.name;
  }
  return null;
}
export function findOwnAck(files, task, agent) {
  for (const f of files) {
    const { fm } = parseFrontMatter(f.text);
    if ((fm.task || '') === task && (fm.command || '') === 'ack' && (fm.from || '').toLowerCase() === agent.toLowerCase()) return f.name;
  }
  return null;
}

// ---- scope check: the runner verifies what the agent changed, never trusts its own report ----
export function globToRegExp(g) {
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; }
    else if (c === '*') re += '[^/]*';
    else re += c.replace(/[.+^${}()|[\]\\?]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}
export function scopeCheck(changed, allowed) {
  const res = allowed.map(globToRegExp);
  const inside = [], outside = [];
  for (const p of changed) (res.some((r) => r.test(p)) ? inside : outside).push(p);
  return { inside, outside };
}

// ---- prompt ----
export const RULES_BLOCK = `KIORLY RULES (binding; read _docs/agent-onboarding/00-START-HERE.md, 05, 07 and 16 in this checkout first)
- Work ONLY inside this git worktree on the branch you were given. Never touch another path, repo, worktree or branch. Never edit the shared main checkout.
- Edit ONLY the files listed under "paths". If the task needs anything else, stop and report BLOCKED with the exact need.
- Do NOT edit _docs/LLM_HANDOFF.md, _docs/agent-mailbox/**, _docs/kuxf/EXECUTION_TRACKER.md or any tracker: the runner and the coordinator own those.
- Never: force-push, merge a PR, run deploy workflows, change flags, weaken a gate or CI check, use --no-verify, touch production, spend money, create accounts, or edit ~/.kimi-code or any Kimi session/credential file.
- No secrets, tokens, patient data, private findings, KRIP/Aesthetics material in any file, commit, PR text or output. Synthetic data only.
- Evidence labels only (BUILT, FIXTURE_TESTED, MEASURED, CODE-READ, UNVERIFIED). Never claim what you did not run. Quote exact commands and results.
- Do not add Co-authored-by or other attribution trailers to commits or PR text; attribution is decided by the coordinator.
- Commit only your own paths (git add <path>, never -A). Docs-only commits carry the token [skip ci] in the message. Push your branch (normal push), then open ONE pull request with gh pr create (base main). Do not merge it.
- The PR body must contain: what changed, test evidence (commands and results), deploy and rollback impact (docs-only: none; delete the files).
- If something is ambiguous or outdated, resolve it from canonical files in the repo and say so in the PR body; if you cannot, stop and report BLOCKED instead of guessing.`;

export function buildPrompt({ task, branch, paths, body, steer = [], redirect = null, worktree }) {
  const parts = [
    `You are Kimi, an engineering agent in the Kiorly multi-agent team (mailbox name: kimi). Task id: ${task}. Worktree: ${worktree}. Branch: ${branch}.`,
    RULES_BLOCK,
    `Owned paths (the ONLY files you may change): ${paths || '(none declared: read-only task, change nothing)'}`,
    `=== TASK HANDOFF (from the assigning agent) ===\n${body.trim()}`,
  ];
  if (redirect) parts.push(`=== REDIRECT (supersedes earlier instructions where they conflict) ===\n${redirect}`);
  if (steer.length) parts.push(`=== STEER NOTES (apply in order) ===\n${steer.map((s, i) => `${i + 1}. ${s}`).join('\n')}`);
  parts.push('When finished reply with: files changed, exact commands run with results, branch, commit SHA, PR URL, anything UNVERIFIED, blockers.');
  return parts.join('\n\n');
}

export const DENY_RULES = [
  ['Bash(git push --force*)', 'never force-push'],
  ['Bash(git push -f*)', 'never force-push'],
  ['Bash(git push * --force*)', 'never force-push'],
  ['Bash(git push * -f*)', 'never force-push'],
  ['Bash(git reset --hard*)', 'never discard work'],
  ['Bash(git commit * --no-verify*)', 'never skip hooks'],
  ['Bash(git push * --no-verify*)', 'never skip hooks'],
  ['Bash(gh pr merge*)', 'merging belongs to the coordinator'],
  ['Bash(gh workflow run*)', 'no deploys or workflow dispatch'],
  ['Bash(gh api -X PUT*)', 'no direct API writes'],
  ['Bash(gh secret*)', 'no secrets management'],
  ['Bash(gh repo delete*)', 'never'],
  ['Bash(rm -rf /*)', 'never'],
  ['Bash(rm -rf ~*)', 'never'],
  ['Bash(rm -rf $HOME*)', 'never'],
  ['Bash(sudo*)', 'no privilege escalation'],
  ['Bash(*~/.kimi-code*)', 'never touch Kimi internals from a task'],
  ['Bash(*.kimi-code/credentials*)', 'never touch credentials'],
];
export function renderLocalToml(rules = DENY_RULES) {
  return rules.map(([pattern, reason]) => `[[permission.rules]]\ndecision = "deny"\npattern = ${JSON.stringify(pattern)}\nreason = ${JSON.stringify('kiorly: ' + reason)}\n`).join('\n');
}

/** stream-json lines from `kimi -p --output-format stream-json` -> summary. Unknown lines are ignored. */
export function summarizeStream(text) {
  const out = { sessionId: null, toolCalls: 0, tools: {}, final: '', version: null };
  for (const l of text.split('\n')) {
    let o; try { o = JSON.parse(l); } catch { continue; }
    if (o.type === 'system.version') out.version = o.version;
    if (o.type === 'session.resume_hint') out.sessionId = o.session_id;
    if (o.role === 'assistant') {
      for (const c of o.tool_calls || []) { out.toolCalls++; const n = c.function?.name || '?'; out.tools[n] = (out.tools[n] || 0) + 1; }
      if (typeof o.content === 'string' && o.content) out.final = o.content;
    }
  }
  return out;
}
