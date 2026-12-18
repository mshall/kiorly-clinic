// Builds v2/MANIFEST.json, STATUS.md and CROSSWALK.md. READ-ONLY over every PROGRESS_g*.md (never edits them).
// Accepted progress lines (any PROGRESS_g*.md, backticks and list markers ignored):
//   short: `P05-V2-R003 | BUILT | <evidence path/url/sha> | <note>`
//   full : the brief's atomic row, status label LAST and evidence the 4th cell from the end (... | evidence | owner | rollback | LABEL)
// Latest line in the owner group's file wins; a row reported by a non-owner is flagged. DONE statuses need evidence or are demoted.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SECTIONS, LABELS, NEEDS_EVIDENCE, DONE, rowId } from './sections.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const V2 = path.resolve(HERE, '..');
const PARENT_DIR = path.resolve(V2, '..');

export function parseProgressLine(raw) {
  const line = raw.replace(/^\s*[-*]?\s*/, '').replace(/`/g, '').replace(/^\|\s*/, '').replace(/\s*\|\s*$/, '');
  const cells = line.split('|').map((c) => c.trim());
  const id = /^(P\d\d-V2-R\d{3})$/.exec(cells[0] || '');
  if (!id) return null;
  if (cells.length >= 2 && LABELS.includes(cells[1])) return { id: id[1], status: cells[1], evidence: cells[2] || '', note: cells.slice(3).join(' | ') };
  // label is the last cell, or the second/third from last when the row ends with a short trailing cell such as `n/a`
  for (const back of [1, 2, 3]) {
    const idx = cells.length - back;
    const last = cells[idx] || '';
    const lead = (/^([A-Z_]+)\b\s*(.*)$/.exec(last) || [])[1]; // label may carry a trailing parenthetical note, e.g. "FIXTURE_TESTED (scheduler DEFERRED)"
    if (cells.length >= 8 && idx >= 5 && lead && LABELS.includes(lead)) return { id: id[1], status: lead, evidence: cells[idx - 3] || '', note: [cells[idx - 2] ? `owner ${cells[idx - 2]}` : '', last.slice(lead.length).trim()].filter(Boolean).join('; ') };
  }
  return { id: id[1], status: null, evidence: '', note: `unparseable status in ${cells.length} cells` };
}

export function build({ dir = V2, now = new Date().toISOString(), write = true } = {}) {
  const warnings = [];
  const rows = [];
  for (const s of SECTIONS) s.rows.forEach((text, i) => rows.push({ id: rowId(s.n, i), section: s.n, owner: s.owner, priority: s.priority, parent: s.parent, existing: s.existing, requirement: text, status: 'PLANNED', evidence: null, note: '', reported_by: null, registered: true }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const files = fs.readdirSync(dir).filter((f) => /^PROGRESS_g[1-8]\.md$/.test(f)).sort();
  const seen = new Map();
  for (const f of files) {
    const author = f.match(/g[1-8]/)[0];
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((l, n) => {
      const p = parseProgressLine(l);
      if (!p) return;
      if (!p.status) return warnings.push(`${f}:${n + 1} ${p.id} ${p.note}`);
      let r = byId.get(p.id);
      if (!r) {
        const sec = SECTIONS.find((s) => s.n === p.id.slice(1, 3));
        if (!sec) return warnings.push(`${f}:${n + 1} unknown section in ${p.id}`);
        r = { id: p.id, section: sec.n, owner: sec.owner, priority: sec.priority, parent: sec.parent, existing: sec.existing, requirement: '(row added by owner group, not in the V2 skeleton)', status: 'PLANNED', evidence: null, note: '', reported_by: null, registered: false };
        rows.push(r); byId.set(p.id, r);
      }
      if (author !== r.owner) warnings.push(`${f}:${n + 1} ${author} reported ${p.id} owned by ${r.owner}`);
      const prev = seen.get(p.id);
      if (prev && prev === r.owner && author !== r.owner) return; // owner file wins over a later non-owner line
      seen.set(p.id, author);
      let status = p.status; let note = p.note;
      if (NEEDS_EVIDENCE.has(status) && !p.evidence) { warnings.push(`${f}:${n + 1} ${p.id} ${status} without evidence, demoted to BUILT`); status = 'BUILT'; note = `demoted from ${p.status}; ${note}`; }
      Object.assign(r, { status, evidence: p.evidence || null, note, reported_by: author });
    });
  }
  const counts = {}; const perSection = {}; const perGroup = {};
  for (const r of rows) {
    counts[r.status] = (counts[r.status] || 0) + 1;
    perSection[r.section] = (perSection[r.section] || 0) + 1;
    const g = (perGroup[r.owner] ||= { rows: 0, done: 0 }); g.rows += 1; if (DONE.has(r.status)) g.done += 1;
  }
  const manifest = { schema: 1, assignment: 'KIORLY_PASSPORT_NETWORK_02', parent: 'KIORLY_PASSPORT_SCALE_01', generated_at: now, progress_files: files, total_rows: rows.length, registered_rows: rows.filter((r) => r.registered).length, per_section: perSection, status_counts: counts, per_group: perGroup, aggregation_warnings: warnings, sections: SECTIONS.map((s) => ({ n: s.n, title: s.title, owner: s.owner, priority: s.priority, parent: s.parent, rows: perSection[s.n] })), rows };

  const parent = loadParent();
  let cw = '# V2 crosswalk (generated): V2 section to SCALE_01 Part A rows to Part B predecessors\n\nV2 names a work package on the same Passport; it never forks it. Part B is context only.\n\n| V2 | Title | Owner | Priority | Parent Part A | Part B predecessors |\n|---|---|---|---|---|---|\n';
  for (const s of SECTIONS) {
    const pa = s.parent.map((p) => `${p} ${parent.titles[p] ?? '?'}`).join('; ');
    const pb = [...new Set(s.parent.flatMap((p) => parent.partB[p] ?? []))].join('; ');
    cw += `| V2-${s.n} | ${s.title} | ${s.owner} | ${s.priority} | ${pa} | ${pb} |\n`;
  }
  let st = `# V2 status (generated ${now})\n\nRows: ${rows.length} (${manifest.registered_rows} from the skeleton). ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}.\n\n| Section | Title | Owner | Prio | Rows | Done (MERGED+) | Blocked | Unverified |\n|---|---|---|---|---|---|---|---|\n`;
  for (const s of SECTIONS) { const rs = rows.filter((r) => r.section === s.n); st += `| ${s.n} | ${s.title} | ${s.owner} | ${s.priority} | ${rs.length} | ${rs.filter((r) => DONE.has(r.status)).length} | ${rs.filter((r) => r.status === 'BLOCKED').length} | ${rs.filter((r) => r.status === 'UNVERIFIED').length} |\n`; }
  st += `\n## Per group\n\n| Group | Rows | Done |\n|---|---|---|\n${Object.entries(perGroup).sort().map(([g, v]) => `| ${g} | ${v.rows} | ${v.done} |`).join('\n')}\n`;
  if (warnings.length) st += `\n## Aggregation warnings\n${warnings.map((w) => `- ${w}`).join('\n')}\n`;
  // deliverables index: which V2 sections own each handover artefact, with the evidence reported by those rows
  const IDX = [['SDK docs and examples', ['01', '26']], ['Permission policies (Patient 360, personas, ops console)', ['02', '11', '23']], ['QR policy registry', ['08']], ['Event contracts (Messaging Hub)', ['21']], ['Service mapping report', ['09']], ['Search fixtures and relevance report', ['20']], ['Mode transitions (Shadow Mode)', ['18']], ['Support runbook inputs', ['23', '12']], ['Cost dashboard (acquisition economics)', ['24', '25']], ['Capacity results', ['27']], ['Receipts, cards and packages', ['07', '14', '15']], ['Geography and resources', ['16', '19']]];
  let ix = '# V2 deliverables index (generated from owner PROGRESS rows)\n\nEach line lists the evidence an owner group reported for a row of the section. Empty means nothing has been reported yet.\n\n';
  for (const [name, secs] of IDX) {
    ix += `## ${name}\n\nSections: ${secs.join(', ')}\n\n`;
    const ev = rows.filter((r) => secs.includes(r.section) && r.evidence);
    ix += ev.length ? ev.map((r) => `- ${r.id} ${r.status} (${r.owner}): ${r.evidence}`).join('\n') + '\n\n' : '- nothing reported yet\n\n';
  }
  // PR / merge SHA / workflow / deployed version table from deploy-table.json (hand-maintained by whoever merges; g8 only renders it)
  let dt = '# V2 PR, merge and deployment table (generated from deploy-table.json)\n\nA row is DEPLOYED_TEST only with a workflow run and the build id read back from the TEST host; MERGED means merged only.\n\n| Group | Repo | PR | Merge SHA | Workflow run | Deployed build id | Verified by | Label |\n|---|---|---|---|---|---|---|---|\n';
  const dtf = path.join(dir, 'deploy-table.json');
  const dtRows = fs.existsSync(dtf) ? JSON.parse(fs.readFileSync(dtf, 'utf8')).rows : [];
  for (const r of dtRows) {
    if (['MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST'].includes(r.label) && !r.merge_sha) warnings.push(`deploy-table ${r.pr} ${r.label} without merge_sha`);
    if (['DEPLOYED_TEST', 'VERIFIED_TEST'].includes(r.label) && (!r.workflow_run || !r.build_id)) warnings.push(`deploy-table ${r.pr} ${r.label} without workflow_run or build_id`);
    dt += `| ${r.group} | ${r.repo} | ${r.pr} | ${r.merge_sha || ''} | ${r.workflow_run || ''} | ${r.build_id || ''} | ${r.verified_by || ''} | ${r.label} |\n`;
  }
  if (!dtRows.length) dt += '| (none yet) | | | | | | | |\n';
  manifest.deploy_rows = dtRows.length;
  if (write) {
    fs.writeFileSync(path.join(dir, 'DEPLOY_TABLE.md'), dt);
    fs.writeFileSync(path.join(dir, 'INDEX.md'), ix);
    fs.writeFileSync(path.join(dir, 'MANIFEST.json'), JSON.stringify(manifest, null, 1) + '\n');
    fs.writeFileSync(path.join(dir, 'CROSSWALK.md'), cw);
    fs.writeFileSync(path.join(dir, 'STATUS.md'), st);
  }
  return { manifest, crosswalk: cw, status: st };
}

function loadParent() {
  const titles = {}; const partB = {};
  try {
    const src = fs.readFileSync(path.join(PARENT_DIR, 'tools', 'sections.mjs'), 'utf8');
    const common = fs.readFileSync(path.join(PARENT_DIR, 'tools', 'common.mjs'), 'utf8');
    const pb = {}; for (const m of common.matchAll(/'(\d\d)':'([^']+)'/g)) pb[m[1]] = m[2];
    for (const m of src.matchAll(/\{ n: '(\d\d)', title: '([^']+)'[^\n]*?predecessor: \[([^\]]*)\]/g)) {
      titles[`P${m[1]}`] = m[2];
      partB[`P${m[1]}`] = [...m[3].matchAll(/S(\d\d)/g)].map((x) => `B${x[1]} ${pb[x[1]] ?? ''}`.trim());
    }
  } catch { /* parent tools absent: crosswalk shows ? */ }
  return { titles, partB };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { manifest } = build();
  console.log(`v2 manifest: ${manifest.total_rows} rows (${manifest.registered_rows} registered), ${manifest.aggregation_warnings.length} warnings`);
}
