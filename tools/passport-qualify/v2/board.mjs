// V2 status board: reads the STATUS_BLOCK v1 at the top of each PROGRESS_g1..g8.md (and PROGRESS_cc-flag-ux.md) READ-ONLY and writes
// _docs/kiorly-passport-scale/v2/STATUS_BOARD.md and STATUS_BOARD.html. No block -> percent is DERIVED from row statuses in that file.
//   node tools/passport-qualify/v2/board.mjs [--now ISO]     (npm run passport:v2:board)
// Block format (any extra whitespace/bullets accepted):
//   <!-- STATUS_BLOCK v1 -->
//   <Agent> | <Updated ISO> | Overall 42% (10/24 rows)
//   DONE: a; b      (or "DONE:" followed by "- item" lines)   same for IN PROGRESS, PENDING, BLOCKED
//   <!-- /STATUS_BLOCK -->
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, parseProgressLine, V2 } from '../../../_docs/kiorly-passport-scale/v2/tools/build.mjs';
import { DONE } from '../../../_docs/kiorly-passport-scale/v2/tools/sections.mjs';

export const STALE_HOURS = 3;
const LISTS = ['DONE', 'IN PROGRESS', 'PENDING', 'BLOCKED'];

export function parseStatusBlock(text) {
  const m = /<!--\s*STATUS_BLOCK v1\s*-->([\s\S]*?)(?:<!--\s*\/?\s*(?:END[_ ]?)?STATUS_BLOCK[^>]*-->|$)/i.exec(text);
  if (!m) return null;
  const lines = m[1].split('\n').map((l) => l.trim()).filter(Boolean);
  const out = { agent: null, updated: null, percent: null, done: null, total: null, lists: Object.fromEntries(LISTS.map((k) => [k, []])) };
  const head = lines.find((l) => /overall/i.test(l) && l.includes('|'));
  if (head) {
    const c = head.replace(/[*`]/g, '').split('|').map((x) => x.trim());
    out.agent = c[0] || null; out.updated = c[1] || null;
    const o = /overall\s*(\d+(?:\.\d+)?)\s*%\s*(?:\((\d+)\s*\/\s*(\d+)[^)]*\))?/i.exec(c.slice(2).join(' '));
    if (o) { out.percent = Number(o[1]); out.done = o[2] != null ? Number(o[2]) : null; out.total = o[3] != null ? Number(o[3]) : null; }
  }
  let cur = null;
  for (const l of lines) {
    if (l === head) continue;
    const h = /^[#>*\s-]*\**\s*(DONE|IN[ _-]PROGRESS|PENDING|BLOCKED)\b\s*\**\s*:?\**\s*(.*)$/i.exec(l);
    if (h) { cur = h[1].toUpperCase().replace(/[_-]/g, ' '); const rest = h[2].replace(/^\**\s*/, '').trim(); if (rest) out.lists[cur].push(...rest.split(/\s*;\s*/).filter(Boolean)); continue; }
    if (cur && /^[-*\d.)]+\s+/.test(l)) out.lists[cur].push(l.replace(/^[-*\d.)]+\s+/, ''));
    else if (cur && !/^</.test(l)) out.lists[cur].push(l);
  }
  return out;
}

export function hoursSince(iso, now) {
  const t = Date.parse(iso || ''); if (Number.isNaN(t)) return null;
  return (Date.parse(now) - t) / 3600000;
}

export function buildBoard({ dir = V2, now = new Date().toISOString(), extraDirs = [path.resolve(V2, '..')] } = {}) {
  const { manifest } = build({ dir, now, write: false });
  const files = [];
  for (let g = 1; g <= 8; g += 1) files.push({ agent: `g${g}`, name: `PROGRESS_g${g}.md`, owner: `g${g}` });
  files.push({ agent: 'cc-flag-ux', name: 'PROGRESS_cc-flag-ux.md', owner: null });
  const agents = [];
  for (const f of files) {
    const p = [dir, ...extraDirs].map((d) => path.join(d, f.name)).find((x) => fs.existsSync(x));
    const grp = f.owner ? manifest.rows.filter((r) => r.owner === f.owner) : [];
    const doneRows = grp.filter((r) => DONE.has(r.status)).length;
    const counts = {}; for (const r of grp) counts[r.status] = (counts[r.status] || 0) + 1;
    const a = { agent: f.agent, file: p ? path.relative(path.resolve(V2, '../../..'), p) : null, present: !!p, rowsOwned: grp.length, rowsMerged: doneRows, counts, block: null, percent: null, percentKind: 'none', updated: null, ageHours: null, stale: true, lists: Object.fromEntries(LISTS.map((k) => [k, []])) };
    if (p) {
      const text = fs.readFileSync(p, 'utf8');
      a.block = parseStatusBlock(text);
      if (!a.block) { const reported = new Set(); for (const l of text.split('\n')) { const r = parseProgressLine(l); if (r?.status) reported.add(r.id); } a.reported = reported.size; }
    }
    if (a.block && a.block.percent != null) { a.percent = a.block.percent; a.percentKind = 'reported'; a.updated = a.block.updated; a.lists = a.block.lists; a.done = a.block.done; a.total = a.block.total; }
    else if (grp.length) { a.percent = Math.round((doneRows / grp.length) * 1000) / 10; a.percentKind = 'derived'; a.done = doneRows; a.total = grp.length; if (a.block) { a.updated = a.block.updated; a.lists = a.block.lists; } }
    a.ageHours = hoursSince(a.updated, now);
    a.stale = a.ageHours === null || a.ageHours > STALE_HOURS;
    agents.push(a);
  }
  const total = manifest.total_rows; const done = manifest.rows.filter((r) => DONE.has(r.status)).length;
  return { generated_at: now, stale_after_hours: STALE_HOURS, overall: { percent: total ? Math.round((done / total) * 1000) / 10 : 0, done, total, rule: 'rows-weighted over the whole V2 manifest; only MERGED, DEPLOYED_TEST or VERIFIED_TEST count' }, status_counts: manifest.status_counts, per_group: manifest.per_group, warnings: manifest.aggregation_warnings, agents };
}

const pct = (a) => (a.percent == null ? 'n/a' : `${a.percent}%${a.percentKind === 'derived' ? ' (derived)' : ''}`);
const ageText = (a) => (a.updated ? `${a.updated}${a.ageHours === null ? ' (unparseable, treated as stale)' : ` (${a.ageHours.toFixed(1)} h ago)`}` : 'no timestamp');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mdCell = (s) => String(s).replace(/\|/g, '/').replace(/\n/g, ' ');

export function renderMd(b) {
  let s = `# V2 status board (generated ${b.generated_at})\n\nOverall V2: **${b.overall.percent}%** (${b.overall.done}/${b.overall.total} rows at MERGED or higher). ${b.overall.rule}.\n\nManifest status counts: ${Object.entries(b.status_counts).map(([k, v]) => `${k} ${v}`).join(', ')}.\n\nA status older than ${b.stale_after_hours} hours is flagged STALE. "derived" means the agent has no STATUS_BLOCK, so the percent is its MERGED-or-higher rows over the rows the V2 skeleton assigns to it.\n\n| Agent | Percent | Done/total rows | Last update | Stale | Block |\n|---|---|---|---|---|---|\n`;
  for (const a of b.agents) s += `| ${a.agent} | ${pct(a)} | ${a.done != null ? `${a.done}/${a.total}` : 'n/a'} | ${mdCell(ageText(a))} | ${a.present ? (a.stale ? 'STALE' : 'fresh') : 'no file'} | ${a.block ? 'STATUS_BLOCK v1' : a.present ? 'missing' : 'n/a'} |\n`;
  for (const a of b.agents) {
    s += `\n## ${a.agent}\n\n`;
    if (!a.present) { s += 'No progress file yet.\n'; continue; }
    for (const k of LISTS) s += `**${k}**\n${a.lists[k].length ? a.lists[k].map((x) => `- ${mdCell(x)}`).join('\n') : '- none reported'}\n\n`;
    if (!a.block) s += `Row counts from the file: ${Object.entries(a.counts).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}.\n`;
  }
  if (b.warnings.length) s += `\n## Aggregation warnings\n${b.warnings.map((w) => `- ${mdCell(w)}`).join('\n')}\n`;
  return s;
}

export function renderHtml(b) {
  const bar = (a) => `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${a.percent ?? 0}" aria-label="${esc(a.agent)} progress"><span style="width:${Math.min(100, a.percent ?? 0)}%"></span></div>`;
  const cards = b.agents.map((a) => `<section class="card" aria-labelledby="h-${esc(a.agent)}">
<h2 id="h-${esc(a.agent)}" dir="auto">${esc(a.agent)} <span class="tag ${a.present ? (a.stale ? 'stale' : 'fresh') : 'none'}">${a.present ? (a.stale ? 'STALE' : 'fresh') : 'no file'}</span></h2>
<p class="pct">${esc(pct(a))}${a.done != null ? ` <small>${a.done}/${a.total} rows</small>` : ''}</p>${bar(a)}
<p class="meta">Last update: <span dir="auto">${esc(ageText(a))}</span>. ${a.block ? 'STATUS_BLOCK v1' : a.present ? 'No STATUS_BLOCK (derived from rows)' : ''}</p>
${a.present ? LISTS.map((k) => `<h3>${k}</h3><ul>${a.lists[k].length ? a.lists[k].map((x) => `<li dir="auto">${esc(x)}</li>`).join('') : '<li class="none">none reported</li>'}</ul>`).join('') : '<p>No progress file yet.</p>'}
</section>`).join('\n');
  const rows = b.agents.map((a) => `<tr><th scope="row" dir="auto">${esc(a.agent)}</th><td>${esc(pct(a))}</td><td>${a.done != null ? `${a.done}/${a.total}` : 'n/a'}</td><td dir="auto">${esc(ageText(a))}</td><td>${a.present ? (a.stale ? 'STALE' : 'fresh') : 'no file'}</td></tr>`).join('');
  return `<!doctype html>
<html lang="en" dir="auto"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kiorly Passport V2 status board</title>
<style>
:root{color-scheme:light dark;--bg:#fff;--fg:#14202b;--mut:#4b5b6b;--card:#f4f7fa;--line:#c9d3dc;--ok:#146c43;--warn:#8a5a00;--bad:#a12626;--acc:#1d4ed8}
@media (prefers-color-scheme:dark){:root{--bg:#10161d;--fg:#e8eef4;--mut:#a9b7c4;--card:#18212b;--line:#334252;--ok:#5fd39a;--warn:#f0b955;--bad:#ff8a8a;--acc:#8ab4ff}}
body{margin:0;padding:1rem;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
main{max-width:70rem;margin:0 auto}h1{font-size:1.5rem}h2{font-size:1.1rem;margin:.2rem 0}h3{font-size:.8rem;letter-spacing:.04em;color:var(--mut);margin:.8rem 0 .2rem}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(18rem,1fr));gap:1rem}.card{background:var(--card);border:1px solid var(--line);border-radius:.6rem;padding:.9rem}
.bar{height:.7rem;background:var(--line);border-radius:1rem;overflow:hidden}.bar span{display:block;height:100%;background:var(--acc);margin-inline-end:auto}
.pct{font-size:1.6rem;margin:.2rem 0}.pct small{font-size:.8rem;color:var(--mut)}.meta,.none{color:var(--mut)}
.tag{font-size:.72rem;border:1px solid currentColor;border-radius:.3rem;padding:0 .35rem;margin-inline-start:.4rem}.tag.fresh{color:var(--ok)}.tag.stale{color:var(--warn)}.tag.none{color:var(--mut)}
table{border-collapse:collapse;width:100%;margin:1rem 0}th,td{border:1px solid var(--line);padding:.35rem .5rem;text-align:start}caption{text-align:start;font-weight:600;padding:.3rem 0}
ul{margin:.1rem 0;padding-inline-start:1.2rem}a:focus,button:focus{outline:3px solid var(--acc)}
</style></head><body><main>
<h1>Kiorly Passport V2 status board</h1>
<p>Generated ${esc(b.generated_at)}. Synthetic, AWS TEST work only. Overall V2: <strong>${b.overall.percent}%</strong> (${b.overall.done}/${b.overall.total} rows at MERGED or higher). Flagged STALE when older than ${b.stale_after_hours} hours; "derived" means no STATUS_BLOCK was found.</p>
<table><caption>Manifest status counts</caption><thead><tr>${Object.keys(b.status_counts).map((k) => `<th scope="col">${esc(k)}</th>`).join('')}</tr></thead><tbody><tr>${Object.values(b.status_counts).map((v) => `<td>${v}</td>`).join('')}</tr></tbody></table>
<table><caption>Agents</caption><thead><tr><th scope="col">Agent</th><th scope="col">Percent</th><th scope="col">Rows</th><th scope="col">Last update</th><th scope="col">State</th></tr></thead><tbody>${rows}</tbody></table>
<div class="grid">${cards}</div>
${b.warnings.length ? `<h2>Aggregation warnings</h2><ul>${b.warnings.map((w) => `<li dir="auto">${esc(w)}</li>`).join('')}</ul>` : ''}
</main></body></html>
`;
}

export function writeBoard(opts = {}) {
  const dir = opts.dir ?? V2; const b = buildBoard(opts);
  fs.writeFileSync(path.join(dir, 'STATUS_BOARD.md'), renderMd(b)); fs.writeFileSync(path.join(dir, 'STATUS_BOARD.html'), renderHtml(b));
  return b;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const i = process.argv.indexOf('--now');
  const b = writeBoard(i > 0 ? { now: process.argv[i + 1] } : {});
  console.log(`board: overall ${b.overall.percent}% (${b.overall.done}/${b.overall.total}); agents ${b.agents.map((a) => `${a.agent} ${pct(a)}${a.stale ? ' STALE' : ''}`).join(', ')}`);
}
