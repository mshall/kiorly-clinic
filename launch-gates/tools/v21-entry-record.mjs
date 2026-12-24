#!/usr/bin/env node
// V21 entry gate (predecessor conditions P1-P5) verdict-record validator. Pure and read-only: it never writes a gate, a
// registry row, a queue state or a claim, and it can only say NOT_MET or MET for a record somebody else assembled. A record
// is accepted only when every condition carries real, current, non-simulated evidence from ONE compatible release set.
// Usage: node launch-gates/tools/v21-entry-record.mjs <record.json> [--current <facts.json>]   (exit 0 MET, 1 NOT_MET, 2 usage)
import { readFileSync } from 'node:fs';
import { staleReasons } from '../lib/staleness.mjs';

export const CONDITIONS = ['P1', 'P2', 'P3', 'P4'];
const SHA = /^[0-9a-f]{40}$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const REAL_KINDS = new Set(['REAL_TEST', 'CI_VERIFIED']); // MEASURED, FIXTURE_TESTED, CODE-READ, simulated never lift an entry condition
const R_KEYS = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
const DRILLS = ['marketplaceOffline', 'providerOutage', 'recovery', 'independentDeploy', 'independentRollback'];

const fail = (condition, code, detail) => ({ condition, code, detail });

function evidenceReasons(id, c, current, now) {
  const out = [];
  const ev = Array.isArray(c?.evidence) ? c.evidence : [];
  if (!ev.length) return [fail(id, 'NO_EVIDENCE', 'no evidence items')];
  const kinds = id === 'P4' ? new Set(['REAL_TEST']) : REAL_KINDS;
  const good = ev.filter((e) => kinds.has(e.kind) && !e.simulated && !e.localRehearsal);
  if (!good.length) out.push(fail(id, 'NO_REAL_EVIDENCE', `needs ${[...kinds].join(' or ')}, not simulated or local`));
  for (const e of ev) {
    if (!e.url || !e.timestampUtc) out.push(fail(id, 'EVIDENCE_INCOMPLETE', 'each item needs url and timestampUtc'));
    for (const [repo, sha] of Object.entries(e.repoShas ?? {})) if (!SHA.test(sha)) out.push(fail(id, 'BAD_SHA', `${repo}: not a full 40 hex sha`));
    for (const r of staleReasons({ ...e, evidenceTimestampUtc: e.timestampUtc, evidenceValidUntilUtc: e.validUntilUtc }, current, now)) out.push(fail(id, r.code, r.detail));
  }
  return out;
}

export function evaluateV21Entry(record, current = null, now = new Date()) {
  const reasons = [];
  const per = {};
  for (const id of CONDITIONS) {
    const c = record?.conditions?.[id];
    const r = [];
    if (!c) r.push(fail(id, 'MISSING_CONDITION', 'condition absent'));
    else {
      if (c.status !== 'MET') r.push(fail(id, 'NOT_DECLARED_MET', `declared ${c.status ?? 'none'}`));
      r.push(...evidenceReasons(id, c, current, now));
      if (id === 'P2') {
        for (const k of R_KEYS) if (c.counts?.[k] !== 0) r.push(fail(id, 'R_NOT_ZERO', `${k}=${c.counts?.[k] ?? 'unmeasured'}`));
        if ((c.inflightEntries ?? 1) !== 0) r.push(fail(id, 'INFLIGHT_ENTRIES', 'inflight baseline entries must be 0'));
        if (c.suppressionOrScannerWeakening !== false) r.push(fail(id, 'SUPPRESSION_NOT_RULED_OUT', 'must state false'));
        if (!c.scannerVersion) r.push(fail(id, 'NO_SCANNER_VERSION', 'scannerVersion required'));
      }
      if (id === 'P4') {
        const d = c.digests ?? {};
        if (!DIGEST.test(d.marketplace ?? '') || !DIGEST.test(d.provider ?? '')) r.push(fail(id, 'DIGEST_MISSING', 'sha256 digest per service required (a web build id is not enough)'));
        else if (d.marketplace === d.provider) r.push(fail(id, 'DIGEST_NOT_DISTINCT', 'services must have distinct artifacts'));
        if (!c.runtimeIds?.marketplace || !c.runtimeIds?.provider) r.push(fail(id, 'RUNTIME_ID_MISSING', 'runtime id per service required'));
        for (const k of DRILLS) if (c.drills?.[k] !== 'PASS') r.push(fail(id, 'DRILL_NOT_PASSED', k));
      }
    }
    per[id] = r.length ? 'NOT_MET' : 'MET';
    reasons.push(...r);
  }
  // one compatible release set: the same repo may not appear with two different shas across conditions
  const seen = {};
  for (const id of CONDITIONS) for (const e of record?.conditions?.[id]?.evidence ?? []) for (const [repo, sha] of Object.entries(e.repoShas ?? {})) {
    if (seen[repo] && seen[repo] !== sha) reasons.push(fail('SET', 'RELEASE_SET_MISMATCH', `${repo}: ${seen[repo].slice(0, 8)} vs ${sha.slice(0, 8)}`));
    seen[repo] ??= sha;
  }
  const p5 = record?.p5 ?? {};
  const p5r = [];
  for (const k of ['verdict', 'approver', 'scannerVersion', 'timestampUtc']) if (!p5[k]) p5r.push(fail('P5', 'P5_FIELD_MISSING', k));
  if (!p5.evidenceLinks?.length) p5r.push(fail('P5', 'P5_FIELD_MISSING', 'evidenceLinks'));
  if (!Object.keys(p5.branchRevisions ?? {}).length || Object.values(p5.branchRevisions ?? {}).some((s) => !SHA.test(s))) p5r.push(fail('P5', 'P5_FIELD_MISSING', 'branchRevisions (full shas)'));
  reasons.push(...p5r);
  per.P5 = p5r.length ? 'NOT_MET' : 'MET';
  const allMet = Object.values(per).every((v) => v === 'MET') && !reasons.some((r) => r.condition === 'SET');
  return { verdict: allMet ? 'MET' : 'NOT_MET', perCondition: per, reasons, note: 'validator output only; it sets no gate and never starts V21' };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [file, flag, cur] = process.argv.slice(2);
  if (!file) { console.error('usage: v21-entry-record.mjs <record.json> [--current <facts.json>]'); process.exit(2); }
  const current = flag === '--current' && cur ? JSON.parse(readFileSync(cur, 'utf8')) : null;
  const res = evaluateV21Entry(JSON.parse(readFileSync(file, 'utf8')), current);
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.verdict === 'MET' ? 0 : 1);
}
