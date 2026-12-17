// CI check for the PASSPORT_SCALE_01 manifest. Exit 1 on: missing section, duplicate id, dropped/added rows vs DENOMINATOR.json,
// invalid status, status that claims delivery without evidence, unknown predecessor reference, stale MANIFEST (rows differ from sections.mjs).
import { SECTIONS, DELIVERY } from './sections.mjs';
import { STATUSES, NEEDS_EVIDENCE, PART_B, readJson, write } from './common.mjs';
const errs = []; const m = readJson('MANIFEST.json'); const d = readJson('DENOMINATOR.json');
const ids = new Set();
for (const r of m.rows) { if (ids.has(r.id)) errs.push(`duplicate id ${r.id}`); ids.add(r.id);
  if (!STATUSES.includes(r.status)) errs.push(`${r.id}: invalid status ${r.status}`);
  if (NEEDS_EVIDENCE.has(r.status) && !r.evidence) errs.push(`${r.id}: ${r.status} needs evidence (PR, SHA, build id or run URL)`);
  if (r.evidence && /^(todo|tbd|n\/a|none|-)$/i.test(r.evidence)) errs.push(`${r.id}: evidence is a placeholder`);
  for (const p of r.predecessor) if (!PART_B[p.slice(1)]) errs.push(`${r.id}: unknown predecessor ${p}`); }
for (let i = 1; i <= 30; i++) { const n = String(i).padStart(2, '0'); if (!m.rows.some((r) => r.section === n)) errs.push(`missing section ${n}`); if (!SECTIONS.some((s) => s.n === n)) errs.push(`sections.mjs lacks section ${n}`); }
const expectedIds = new Set([...SECTIONS.flatMap((s) => s.rows.map((_, i) => `P${s.n}-R${String(i + 1).padStart(3, '0')}`)), ...DELIVERY.rows.map((_, i) => `PDL-R${String(i + 1).padStart(3, '0')}`)]);
for (const id of expectedIds) if (!ids.has(id)) errs.push(`MANIFEST is missing ${id} (run node tools/build.mjs)`);
for (const id of ids) if (!expectedIds.has(id)) errs.push(`MANIFEST has unexpected ${id}`);
const per = {}; for (const r of m.rows) per[r.section] = (per[r.section] || 0) + 1;
for (const k of new Set([...Object.keys(per), ...Object.keys(d.per_section)])) if (per[k] !== d.per_section[k]) errs.push(`denominator changed for section ${k}: locked ${d.per_section[k]}, manifest ${per[k]}`);
if (m.rows.length !== d.total_rows) errs.push(`total rows ${m.rows.length} != locked ${d.total_rows}`);
if (process.argv.includes('--accept-denominator')) { write('DENOMINATOR.json', JSON.stringify({ ...d, per_section: per, total_rows: m.rows.length }, null, 1) + '\n'); console.log('denominator updated (needs review)'); process.exit(0); }
if (errs.length) { console.error(errs.map((e) => `FAIL ${e}`).join('\n')); process.exit(1); }
console.log(`manifest OK: ${m.rows.length} rows, 30 sections + delivery`);
