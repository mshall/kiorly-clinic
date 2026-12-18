// CI check: skeleton intact (13 sections), release-state final status UNRELEASED, deploy rows well formed, MANIFEST.json parses and has the current skeleton.
// Staleness against other groups' PROGRESS files is reported but only fails with --strict (other groups append concurrently).
import fs from 'node:fs'; import path from 'node:path';
import { SECTIONS, rowId } from './sections.mjs';
import { build, V3 } from './build.mjs';
const errs = []; const strict = process.argv.includes('--strict');
if (SECTIONS.length !== 13) errs.push(`expected 13 sections, found ${SECTIONS.length}`);
const ids = new Set(); for (const s of SECTIONS) s.rows.forEach((_, i) => { const id = rowId(s.n, i); if (ids.has(id)) errs.push(`duplicate id ${id}`); ids.add(id); });
const fresh = build({ write: false }); const rs = JSON.parse(fs.readFileSync(path.join(V3, 'release-state.json'), 'utf8'));
if (rs.final_status !== 'UNRELEASED') errs.push(`release-state final_status must be UNRELEASED, found ${rs.final_status}`);
if (/NOT_REACHED/.test(fresh.manifest.ladder.publicly_released) === false) errs.push('publicly_released rung must stay NOT_REACHED');
if (fresh.manifest.aggregation_warnings.some((w) => /deploy-table/.test(w))) errs.push('deploy-table has rows without merge_sha, workflow_run or build_id');
let cur; try { cur = JSON.parse(fs.readFileSync(path.join(V3, 'MANIFEST.json'), 'utf8')); } catch { errs.push('MANIFEST.json missing or invalid: run npm run passport:v3:manifest'); }
if (cur) {
  if (cur.total_rows < ids.size) errs.push('MANIFEST.json older than the skeleton: run npm run passport:v3:manifest');
  const strip = (m) => JSON.stringify({ ...m, generated_at: null });
  if (strip(cur) !== strip(fresh.manifest)) { const m = 'MANIFEST.json differs from a fresh aggregation (other groups appended progress?): run npm run passport:v3:manifest'; if (strict) errs.push(m); else console.warn(`warning: ${m}`); }
}
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log(`v3 manifest ok: ${fresh.manifest.total_rows} rows, ${fresh.manifest.aggregation_warnings.length} warnings, final ${rs.final_status}`);
