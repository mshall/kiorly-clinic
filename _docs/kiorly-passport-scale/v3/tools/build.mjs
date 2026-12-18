// Builds v3/MANIFEST.json, STATUS.md, DEPLOY_TABLE.md and HANDOVER_AR_EG.md. READ-ONLY over every PROGRESS_v3_g*.md (never edits them).
// Accepted progress lines (backticks and list markers ignored):
//   short: P05-V3-R003 | BUILT | <evidence path/url/sha> | <note>
//   full : the atomic row, status label LAST and evidence the 4th cell from the end (... | evidence | owner | rollback | LABEL)
// Latest line wins in the owner group's file; a row reported by a non-owner is flagged. Evidence-needing labels without evidence are demoted to BUILT.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SECTIONS, LABELS, NEEDS_EVIDENCE, DONE, rowId } from './sections.mjs';
import { handover } from './handover.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const V3 = path.resolve(HERE, '..');
export const EVIDENCE = path.resolve(V3, '../../../tools/passport-qualify/v3/evidence/rehearsal.json');

export function parseProgressLine(raw) {
  const line = raw.replace(/^\s*[-*]?\s*/, '').replace(/`/g, '').replace(/^\|\s*/, '').replace(/\s*\|\s*$/, '');
  const cells = line.split('|').map((c) => c.trim());
  const id = /^(P\d\d-V3-R\d{3})$/.exec(cells[0] || '');
  if (!id) return null;
  if (cells.length >= 2 && LABELS.includes(cells[1])) return { id: id[1], status: cells[1], evidence: cells[2] || '', note: cells.slice(3).join(' | ') };
  const last = cells[cells.length - 1];
  const lead = (/^([A-Z_]+)\b\s*(.*)$/.exec(last) || [])[1];
  if (cells.length >= 8 && lead && LABELS.includes(lead)) return { id: id[1], status: lead, evidence: cells[cells.length - 4] || '', note: [cells[cells.length - 3] ? `owner ${cells[cells.length - 3]}` : '', last.slice(lead.length).trim()].filter(Boolean).join('; ') };
  return { id: id[1], status: null, evidence: '', note: `unparseable status in ${cells.length} cells` };
}

/** Reads every PROGRESS_v3_g*.md and returns Map(rowId -> {status,evidence,note,by}) plus warnings. Exported for the rehearsal PRODUCT layer. */
export function readProgress(dir = V3) {
  const rows = new Map(); const warnings = [];
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^PROGRESS_v3_g[1-8]\.md$/.test(f)).sort() : [];
  for (const f of files) {
    const author = f.match(/g[1-8]/)[0];
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((l, n) => {
      const p = parseProgressLine(l); if (!p) return;
      if (!p.status) return warnings.push(`${f}:${n + 1} ${p.id} ${p.note}`);
      const sec = SECTIONS.find((s) => s.n === p.id.slice(1, 3)); if (!sec) return warnings.push(`${f}:${n + 1} unknown section in ${p.id}`);
      if (author !== sec.owner) warnings.push(`${f}:${n + 1} ${author} reported ${p.id} owned by ${sec.owner}`);
      const prev = rows.get(p.id); if (prev && prev.by === sec.owner && author !== sec.owner) return;
      let { status, note } = p;
      if (NEEDS_EVIDENCE.has(status) && !p.evidence) { warnings.push(`${f}:${n + 1} ${p.id} ${status} without evidence, demoted to BUILT`); status = 'BUILT'; note = `demoted from ${p.status}; ${note}`; }
      rows.set(p.id, { id: p.id, status, evidence: p.evidence || null, note, by: author });
    });
  }
  return { rows, warnings, files };
}

export function build({ dir = V3, now = new Date().toISOString(), write = true } = {}) {
  const { rows: prog, warnings, files } = readProgress(dir);
  const rows = [];
  for (const s of SECTIONS) s.rows.forEach((text, i) => { const id = rowId(s.n, i); rows.push({ id, section: s.n, owner: s.owner, priority: s.priority, requirement: text, registered: true, status: 'PLANNED', evidence: null, note: '', reported_by: null }); });
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const [id, p] of prog) {
    let r = byId.get(id);
    if (!r) { const sec = SECTIONS.find((s) => s.n === id.slice(1, 3)); r = { id, section: sec.n, owner: sec.owner, priority: sec.priority, requirement: '(row added by owner group, not in the V3 skeleton)', registered: false, status: 'PLANNED', evidence: null, note: '', reported_by: null }; rows.push(r); byId.set(id, r); }
    Object.assign(r, { status: p.status, evidence: p.evidence, note: p.note, reported_by: p.by });
  }
  const counts = {}; const perSection = {}; const perGroup = {};
  for (const r of rows) { counts[r.status] = (counts[r.status] || 0) + 1; perSection[r.section] = (perSection[r.section] || 0) + 1; const g = (perGroup[r.owner] ||= { rows: 0, done: 0 }); g.rows += 1; if (DONE.has(r.status)) g.done += 1; }
  const dtf = path.join(dir, 'deploy-table.json'); const dtRows = fs.existsSync(dtf) ? JSON.parse(fs.readFileSync(dtf, 'utf8')).rows : [];
  const rs = JSON.parse(fs.readFileSync(path.join(dir, 'release-state.json'), 'utf8'));
  for (const r of dtRows) {
    if (['MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST'].includes(r.label) && !r.merge_sha) warnings.push(`deploy-table ${r.pr} ${r.label} without merge_sha`);
    if (['DEPLOYED_TEST', 'VERIFIED_TEST'].includes(r.label) && (!r.workflow_run || !r.build_id)) warnings.push(`deploy-table ${r.pr} ${r.label} without workflow_run or build_id`);
  }
  const ladder = [
    ['implemented', rows.filter((r) => ['BUILT', 'FIXTURE_TESTED', ...DONE].includes(r.status)).length ? 'REACHED_PARTIAL' : 'NOT_REACHED', `${rows.filter((r) => ['BUILT', 'FIXTURE_TESTED', ...DONE].includes(r.status)).length} rows BUILT or beyond`],
    ['merged', dtRows.some((r) => ['MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST'].includes(r.label)) ? 'REACHED_PARTIAL' : 'NOT_REACHED', `${dtRows.filter((r) => ['MERGED', 'DEPLOYED_TEST', 'VERIFIED_TEST'].includes(r.label)).length} V3 PRs in deploy-table.json`],
    ['aws_test_deployed', dtRows.some((r) => ['DEPLOYED_TEST', 'VERIFIED_TEST'].includes(r.label)) ? 'REACHED_PARTIAL' : 'NOT_REACHED', `${dtRows.filter((r) => ['DEPLOYED_TEST', 'VERIFIED_TEST'].includes(r.label)).length} deploy rows with build id read back`],
    ['native_built', rs.native_builds.length ? 'REACHED_PARTIAL' : 'NOT_REACHED', `${rs.native_builds.length} test binaries recorded`],
    ['device_verified', rs.device_verified.length ? 'REACHED_PARTIAL' : 'NOT_REACHED', `${rs.device_verified.length} device runs recorded`],
    ['pilot_eligible', rs.pilot_eligible ? 'REACHED' : 'NOT_REACHED', 'founder decision, not set by this tool'],
    ['publicly_released', 'NOT_REACHED', 'forbidden under this authorization'],
  ];
  const manifest = { schema: 1, assignment: 'KIORLY_ONE_PATIENT_APP_03', predecessor: 'KIORLY_PASSPORT_NETWORK_02', generated_at: now, progress_files: files, total_rows: rows.length, registered_rows: rows.filter((r) => r.registered).length, per_section: perSection, status_counts: counts, per_group: perGroup, final_status: rs.final_status, ladder: Object.fromEntries(ladder.map(([k, v]) => [k, v])), ladder_basis: Object.fromEntries(ladder.map(([k, , b]) => [k, b])), aggregation_warnings: warnings, deploy_rows: dtRows.length, rows };
  let dt = '# V3 PR, merge and deployment table (generated from deploy-table.json)\n\nA row is DEPLOYED_TEST only with a workflow run and the build id read back from the TEST host. MERGED means merged only. AWS deployment never proves an updated native app.\n\n| Group | Repo | PR | Merge SHA | Workflow run | Deployed build id | Verified by | Label |\n|---|---|---|---|---|---|---|---|\n';
  for (const r of dtRows) dt += `| ${r.group} | ${r.repo} | ${r.pr} | ${r.merge_sha || ''} | ${r.workflow_run || ''} | ${r.build_id || ''} | ${(r.verified_by || '').replace(/\|/g, '/')} | ${r.label} |\n`;
  if (!dtRows.length) dt += '| (none yet) | | | | | | | |\n';
  let st = `# V3 status (generated ${now})\n\nAssignment KIORLY_ONE_PATIENT_APP_03. Rows: ${rows.length} (${manifest.registered_rows} from the skeleton). ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}.\n\n**Final status: ${rs.final_status}** (this authorization never releases publicly).\n\n## Release ladder\n\n| Rung | State | Basis |\n|---|---|---|\n${ladder.map(([k, v, b]) => `| ${k} | ${v} | ${b} |`).join('\n')}\n\n## Sections\n\n| Section | Title | Owner | Prio | Rows | Done (MERGED+) | Blocked | Unverified |\n|---|---|---|---|---|---|---|---|\n`;
  for (const s of SECTIONS) { const x = rows.filter((r) => r.section === s.n); st += `| ${s.n} | ${s.title} | ${s.owner} | ${s.priority} | ${x.length} | ${x.filter((r) => DONE.has(r.status)).length} | ${x.filter((r) => r.status === 'BLOCKED').length} | ${x.filter((r) => r.status === 'UNVERIFIED').length} |\n`; }
  st += `\n## Per group\n\n| Group | Rows | Done |\n|---|---|---|\n${Object.entries(perGroup).sort().map(([g, v]) => `| ${g} | ${v.rows} | ${v.done} |`).join('\n')}\n`;
  if (warnings.length) st += `\n## Aggregation warnings\n${warnings.map((w) => `- ${w}`).join('\n')}\n`;
  const rehearsal = fs.existsSync(EVIDENCE) ? JSON.parse(fs.readFileSync(EVIDENCE, 'utf8')) : null;
  const evd = (f) => { const x = path.join(path.dirname(EVIDENCE), f); return fs.existsSync(x) ? JSON.parse(fs.readFileSync(x, 'utf8')) : null; };
  const ho = handover({ manifest, rows, dtRows, rs, rehearsal, now, product: evd('product-run.json'), hosted: evd('hosted-v3.json') });
  if (write) {
    fs.writeFileSync(path.join(dir, 'DEPLOY_TABLE.md'), dt); fs.writeFileSync(path.join(dir, 'MANIFEST.json'), JSON.stringify(manifest, null, 1) + '\n');
    fs.writeFileSync(path.join(dir, 'STATUS.md'), st); fs.writeFileSync(path.join(dir, 'HANDOVER_AR_EG.md'), ho);
  }
  return { manifest, status: st, deployTable: dt, handover: ho };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { const { manifest } = build(); console.log(`v3 manifest: ${manifest.total_rows} rows (${manifest.registered_rows} registered), ${manifest.aggregation_warnings.length} warnings, final ${manifest.final_status}`); }
