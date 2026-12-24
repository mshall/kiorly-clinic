// Read-only static dashboard for the founder (W385). Generated from runner state + mailbox front matter.
// MIRRORED view: a report about the work, never the live session. No tokens, no secrets, no network, no Kimi internals read.
import { scanSecrets } from './lib.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = (s) => (scanSecrets(String(s ?? '')).length ? '[withheld]' : esc(s));
const PILL = { UNDER_REVIEW: '#1a7f37', IN_PROGRESS: '#0969da', PAUSED: '#9a6700', BLOCKED: '#cf222e', FAILED: '#cf222e', SCOPE_VIOLATION: '#cf222e', LOST_CLAIM: '#cf222e', IMPLEMENTED_NO_PR: '#9a6700', CANCELLED: '#6e7781', TIMED_OUT: '#9a6700' };

export function renderDashboard({ agent, state, mailbox, paused, generatedAt }) {
  const rows = Object.entries(state.tasks).map(([id, t]) => {
    const pr = t.verified?.pr;
    return `<tr><td><b>${safe(id)}</b><br><small>${safe(t.subject || '')}</small></td>
<td><span class="pill" style="background:${PILL[t.status] || '#6e7781'}">${safe(t.status)}</span></td>
<td>${safe(t.assignedBy || '')}</td><td><code>${safe(t.branch || '')}</code></td>
<td>${pr ? `<a href="${safe(pr.url)}">PR #${safe(pr.number)}</a> (${safe(pr.state)})` : 'none'}</td>
<td>${t.verified ? `${safe(t.verified.commits)} commit(s), ${safe(t.verified.changed.length)} file(s), outside scope: ${safe(t.verified.outside.length)}` : ''}</td>
<td>${t.session ? `<code>kimi vis ${safe(t.session)}</code>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="7">No tasks yet.</td></tr>';
  const mb = mailbox.map((m) => `<tr><td><code>${safe(m.name)}</code></td><td>${safe(m.type)}</td><td>${safe(m.task || '')}</td><td>${safe(m.subject)}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kimi work (mirrored report)</title>
<style>body{font:14px/1.5 -apple-system,system-ui,sans-serif;margin:24px;color:#1f2328}h1{font-size:20px}table{border-collapse:collapse;width:100%;margin:8px 0 24px}td,th{border:1px solid #d0d7de;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f6f8fa}.pill{color:#fff;border-radius:10px;padding:1px 8px;font-size:12px}.banner{background:#fff8c5;border:1px solid #d4a72c;padding:10px 14px;border-radius:6px}.live{background:#ddf4ff;border:1px solid #54aeff;padding:10px 14px;border-radius:6px;margin-top:12px}small{color:#57606a}code{background:#f6f8fa;padding:1px 4px;border-radius:4px}</style></head><body>
<h1>Kimi work, agent <code>${safe(agent)}</code> ${paused ? '<span class="pill" style="background:#9a6700">PAUSED</span>' : ''}</h1>
<div class="banner"><b>MIRRORED, not live.</b> This page is generated from the runner's checkpoint file and mailbox headers at ${safe(generatedAt)}. It reports what the runner verified in git and GitHub; it does not stream the agent's session. Open the PR links for the real diff and CI.</div>
<div class="live"><b>LIVE views (real session):</b> in a terminal run <code>kimi vis &lt;session id&gt;</code> (read-only visualizer, 127.0.0.1) or <code>kimi web</code> (loopback web UI, token in the printed URL; never share it). Session ids are in the table. Instructions: <code>_docs/agent-onboarding/kimi-founder-visibility.md</code>.</div>
<h2>Tasks</h2><table><tr><th>Task</th><th>Status</th><th>Assigned by</th><th>Branch</th><th>PR</th><th>Runner-verified</th><th>Live session</th></tr>${rows}</table>
<h2>Recent mailbox messages to or from ${safe(agent)}</h2><table><tr><th>File</th><th>Type</th><th>Task</th><th>Subject</th></tr>${mb}</table>
</body></html>`;
}
