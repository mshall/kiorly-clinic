#!/usr/bin/env node
// G01 row-proposal validator (governance lane). Read-only: it never edits the ledger, the checker, a gate, a count or a critical flag.
// Lane agents write proposed row updates to a private results file; before anyone applies them, run this to reject the proposals that could not close a row honestly:
//   - a BUILT proposal without a merged commit, a PR and at least one test id, or whose evidence points at a backlog, queue, prompt or generated location
//   - the same evidence (commit+test, or one screenshot/recording location) backing rows in more than one section, or more than 10 rows, without a written justification
//   - an UNVERIFIED proposal without a dated next action in the future, a NOT_IMPLEMENTED proposal without a reason
//   - any attempt to carry a ledger field (critical, criticalOpen, owner) in a proposal
//   node validate-row-proposals.mjs <proposals.json ...> [--ledger <requirements-ledger.json>] [--today YYYY-MM-DD]
// Output is counts and row ids only (never row titles). Exit 0 clean, 1 errors, 2 usage.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const LABELS = ['BUILT', 'UNVERIFIED', 'NOT_IMPLEMENTED'];
const DENY_EVIDENCE = /(^|[\/_.-])(backlog|queue|queued|prompts?|generated|drafts?)([\/_.-]|$)/i;
const FORBIDDEN_KEYS = ['critical', 'criticalOpen', 'owner', 'label', 'recordedState'];
const BULK_LIMIT = 10;
const sectionOf = (id) => String(id).split('-')[0];

export function validate(proposals, { ledgerRows = null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const errs = [];
  const seen = new Set();
  const byEvidence = new Map();
  for (const p of proposals) {
    const id = p?.id;
    const e = (m) => errs.push(`${id ?? '(no id)'}: ${m}`);
    if (typeof id !== 'string' || !/^S\d{2}-R\d{3}$/.test(id)) { e('bad row id'); continue; }
    if (seen.has(id)) e('duplicate proposal');
    seen.add(id);
    for (const k of FORBIDDEN_KEYS) if (k in p) e(`proposal carries ledger field "${k}" (proposals never edit the ledger)`);
    if (ledgerRows) {
      const row = ledgerRows.get(id);
      if (!row) e('row not in the ledger');
      else if (row.critical !== true) e('row is not a critical row');
    }
    if (!LABELS.includes(p.proposedLabel)) { e(`bad proposedLabel ${p.proposedLabel}`); continue; }
    if (p.proposedLabel === 'BUILT') {
      if (!p.pr) e('BUILT needs a pr');
      if (!/^[0-9a-f]{7,40}$/i.test(String(p.commit ?? ''))) e('BUILT needs a merged commit sha');
      if (!Array.isArray(p.testIds) || p.testIds.length === 0) e('BUILT needs at least one test id');
      if (!p.evidenceUri) e('BUILT needs an evidenceUri');
      else if (DENY_EVIDENCE.test(String(p.evidenceUri))) e('evidenceUri points at a backlog, queue, prompt or generated location, which can never discharge a row');
      const pairs = (Array.isArray(p.testIds) ? p.testIds : []).map((t) => `${p.commit}:${t}`);
      // evidence is identified by commit+test; a screenshot or recording (image, video, pdf) is identified by its location, so one cannot back several rows
      const media = /\.(png|jpe?g|gif|webp|mp4|mov|pdf)(\?|#|$)/i.test(String(p.evidenceUri ?? '')) ? [`uri:${p.evidenceUri}`] : [];
      for (const k of [...pairs, ...media]) {
        if (!byEvidence.has(k)) byEvidence.set(k, []);
        byEvidence.get(k).push(p);
      }
    }
    if (p.proposedLabel === 'UNVERIFIED') {
      // the date may sit in nextAction itself or in a separate nextActionDate field (both shapes are in use)
      const m = `${p.nextAction ?? ''} ${p.nextActionDate ?? ''}`.match(/\b(\d{4}-\d{2}-\d{2})\b/);
      if (!p.nextAction || !m) e('UNVERIFIED needs a nextAction with a date (YYYY-MM-DD)');
      else if (m[1] < today) e(`nextAction date ${m[1]} is in the past`);
    }
    if (p.proposedLabel === 'NOT_IMPLEMENTED' && !String(p.note ?? '').trim()) e('NOT_IMPLEMENTED needs a reason in note');
  }
  for (const [k, rows] of byEvidence) {
    const sections = new Set(rows.map((r) => sectionOf(r.id)));
    const justified = rows.every((r) => String(r.sharedEvidenceJustification ?? '').trim());
    if (((k.startsWith('uri:') && rows.length > 1) || sections.size > 1 || rows.length > BULK_LIMIT) && !justified) {
      errs.push(`${rows.map((r) => r.id).join(',')}: the same evidence (${k.startsWith('uri:') ? 'uri' : 'commit+test'}) backs ${rows.length} rows in ${sections.size} section(s) without a sharedEvidenceJustification on each`);
    }
  }
  return { errs, counts: { proposals: proposals.length, built: proposals.filter((p) => p.proposedLabel === 'BUILT').length, unverified: proposals.filter((p) => p.proposedLabel === 'UNVERIFIED').length, held: proposals.filter((p) => p.proposedLabel === 'NOT_IMPLEMENTED').length } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
  const ledgerFile = opt('--ledger');
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10);
  if (args.length === 0) { console.error('usage: validate-row-proposals.mjs <proposals.json ...> [--ledger f] [--today YYYY-MM-DD]'); process.exit(2); }
  let ledgerRows = null;
  if (ledgerFile) {
    const led = JSON.parse(readFileSync(ledgerFile, 'utf8'));
    ledgerRows = new Map((led.sections ?? []).flatMap((s) => (s.requirements ?? []).map((r) => [r.id, r])));
  }
  let bad = 0;
  for (const f of args) {
    const { errs, counts } = validate(JSON.parse(readFileSync(f, 'utf8')), { ledgerRows, today });
    console.log(`${f}: ${JSON.stringify(counts)} errors=${errs.length}`);
    for (const x of errs) console.log(`  ERROR ${x}`);
    bad += errs.length;
  }
  process.exit(bad ? 1 : 0);
}
