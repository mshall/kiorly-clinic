// Reads the sibling PROGRESS_ps-*.md files (read-only). The latest line for a row wins (README rule).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const RANK = { PLANNED: 0, RUNNING: 1, BUILT: 2, FIXTURE_TESTED: 3, MERGED: 4, DEPLOYED_TEST: 5, VERIFIED_TEST: 6, HUMAN_REVIEW_PENDING: 6, PILOT_PENDING: 7, ACCEPTED: 8, BLOCKED: -1, DEFERRED_BY_SCOPE: -2 };

export function readProgress(dir) {
  const rows = new Map();
  if (!existsSync(dir)) return rows;
  for (const f of readdirSync(dir).filter((x) => /^PROGRESS_ps-\d+\.md$/.test(x)).sort()) {
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
      const m = /^(P\d\d-R\d{3}|PDL-R\d{3})\s*\|\s*([A-Z_]+)\s*\|\s*([^|]*)\|?\s*(.*)$/.exec(line.replace(/^`+|`+$/g, ''));
      if (m) rows.set(m[1], { id: m[1], status: m[2], evidence: m[3].trim(), note: m[4].trim(), file: f });
    }
  }
  return rows;
}
/** True only when every listed row exists and is at least MERGED. A missing row is "not built". */
export function mergedAll(rows, ids) {
  return ids.every((id) => { const r = rows.get(id); return r && (RANK[r.status] ?? -1) >= RANK.MERGED; });
}
export function describe(rows, ids) {
  return ids.map((id) => { const r = rows.get(id); return `${id}:${r ? r.status : 'NO_ROW'}`; }).join(' ');
}
