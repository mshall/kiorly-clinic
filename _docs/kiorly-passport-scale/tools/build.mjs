// Builds MANIFEST.json (+ CROSSWALK.md, STATUS.md) from sections.mjs and the sibling PROGRESS_*.md files.
// Progress line format (one per row, any PROGRESS_*.md): `P05-R003 | BUILT | <evidence url or path> | <note>`
// Sibling sessions never edit MANIFEST.json; this script aggregates their files read-only.
import fs from 'node:fs';
import { SECTIONS, DELIVERY } from './sections.mjs';
import { DIR, STATUSES, PART_B, read, readJson, write } from './common.mjs';

const prev = fs.existsSync(`${DIR}/MANIFEST.json`) ? readJson('MANIFEST.json') : null;
const rows = [];
for (const s of SECTIONS) s.rows.forEach((text, i) => rows.push({ id: `P${s.n}-R${String(i + 1).padStart(3, '0')}`, section: s.n, owner: s.owner, repo: s.repo, requirement: text, predecessor: s.predecessor.map((p) => p.replace('S', 'B')), status: 'PLANNED', evidence: null, rollback: 'Flag OFF, expand-only migration, revert PR; no destructive data reversal', next_action: 'Owner session to inspect current behaviour, classify existing/partial/absent, then implement', note: '' }));
DELIVERY.rows.forEach((text, i) => rows.push({ id: `PDL-R${String(i + 1).padStart(3, '0')}`, section: 'DL', owner: DELIVERY.owner, repo: 'cross-repo', requirement: text, predecessor: [], status: 'PLANNED', evidence: null, rollback: 'Revert the affected TEST increment only', next_action: 'ps-08 to coordinate after component merges', note: '' }));

// aggregate sibling progress (latest line per id wins; unknown ids/statuses are reported, never applied)
// co-owners: sessions started later that extend a section across more repositories (reported rows are not flagged)
const COOWNERS = { '08': ['ps-09'] };
const problems = [];
const byId = new Map(rows.map((r) => [r.id, r]));
for (const f of fs.readdirSync(DIR).filter((x) => /^PROGRESS_ps-\d\d\.md$/.test(x)).sort()) {
  const author = f.match(/ps-\d\d/)[0];
  read(f).split('\n').forEach((line, n) => {
    const m = line.match(/^\s*(PDL-R\d{3}|P\d\d-R\d{3})\s*\|\s*([A-Z_]+)\s*\|\s*([^|]*)\|?\s*(.*)$/);
    if (!m) return;
    const r = byId.get(m[1]);
    if (!r) return problems.push(`${f}:${n + 1} unknown row ${m[1]}`);
    if (!STATUSES.includes(m[2])) return problems.push(`${f}:${n + 1} invalid status ${m[2]}`);
    if (r.owner !== author && author !== 'ps-01' && !(COOWNERS[r.section] || []).includes(author)) problems.push(`${f}:${n + 1} ${author} reported a row owned by ${r.owner} (applied anyway, flagged)`);
    r.status = m[2]; r.evidence = m[3].trim() || null; r.note = m[4].trim(); r.reported_by = author;
  });
}
const counts = {}; for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;
const perSection = {}; for (const r of rows) perSection[r.section] = (perSection[r.section] || 0) + 1;
const manifest = { schema: 1, assignment: 'KIORLY_PASSPORT_SCALE_01', generated_at: new Date().toISOString(), total_rows: rows.length, per_section: perSection, status_counts: counts, aggregation_warnings: problems, sections: SECTIONS.map((s) => ({ n: s.n, title: s.title, owner: s.owner, repo: s.repo, rows: perSection[s.n] })), rows };
write('MANIFEST.json', JSON.stringify(manifest, null, 1) + '\n');
if (!fs.existsSync(`${DIR}/DENOMINATOR.json`)) write('DENOMINATOR.json', JSON.stringify({ note: 'Locked row counts per section. Changing a count needs a reviewed edit of this file (node tools/check.mjs --accept-denominator after review).', per_section: perSection, total_rows: rows.length }, null, 1) + '\n');

// crosswalk to Part B
let cw = '# Crosswalk: Part A rows to Part B predecessor sections\n\nPart B ids are written B01..B32 (the 32-section KIORLY_CLOSURE_32 brief). Part B is context only and is not re-queued.\n\n| Part A | Title | Owner | Part B predecessors |\n|---|---|---|---|\n';
for (const s of SECTIONS) cw += `| P${s.n} | ${s.title} | ${s.owner} | ${s.predecessor.map((p) => `B${p.slice(1)} ${PART_B[p.slice(1)]}`).join('; ')} |\n`;
write('CROSSWALK.md', cw);

// status view
let st = `# Status (generated ${manifest.generated_at})\n\nRows: ${rows.length}. ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}.\n\n| Section | Title | Owner | Rows | Done (MERGED+) | Blocked |\n|---|---|---|---|---|---|\n`;
const done = new Set(['MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST', 'ACCEPTED']);
for (const s of SECTIONS) { const rs = rows.filter((r) => r.section === s.n); st += `| ${s.n} | ${s.title} | ${s.owner} | ${rs.length} | ${rs.filter((r) => done.has(r.status)).length} | ${rs.filter((r) => r.status === 'BLOCKED').length} |\n`; }
if (problems.length) st += `\n## Aggregation warnings\n${problems.map((p) => `- ${p}`).join('\n')}\n`;
write('STATUS.md', st);
console.log(`manifest: ${rows.length} rows, ${problems.length} warnings`);
