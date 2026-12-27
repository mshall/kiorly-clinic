#!/usr/bin/env node
// V22.3 L: reproducible review-queue counts from agent-mailbox file names (read-only, no network).
// usage: node scripts/ci/ci-mailbox-stats.mjs [dir=_docs/agent-mailbox] [--json]
// File-name labels are agent-assigned; lags are label-minutes. Pairing is by worker name and is weak.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ts = (n) => {
  const m = n.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})Z/);
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
};
export function parse(names) {
  return names
    .map((n) => {
      const m = n.match(/^(\d{8}T\d{4}Z)-(.+?)-to-(.+?)-(REQUEST|ANSWERS?|FYI|ACK|DONE|STEER|QUEUE|CONFLICT|IDLE|REVIEW|ASSIGN)-/);
      return m && { n, t: ts(n), from: m[2], to: m[3], type: m[4] };
    })
    .filter(Boolean);
}
export function stats(names) {
  const rows = parse(names);
  const rev = rows.filter((r) => /review/i.test(r.n));
  const req = rev.filter((r) => r.type === 'REQUEST');
  const ans = rev.filter((r) => /^ANSWER/.test(r.type));
  const used = new Set();
  const lags = [];
  const unanswered = [];
  for (const r of req) {
    const a = ans.find((a) => !used.has(a.n) && a.t >= r.t && a.to === r.from);
    if (a) { used.add(a.n); lags.push((a.t - r.t) / 60000); } else unanswered.push(r.n);
  }
  lags.sort((a, b) => a - b);
  // linear interpolation between closest ranks (type 7), same as the scorecard percentiles
  const q = (p) => {
    if (!lags.length) return null;
    const h = p * (lags.length - 1);
    const lo = Math.floor(h);
    const hi = Math.min(lo + 1, lags.length - 1);
    return Math.round((lags[lo] + (h - lo) * (lags[hi] - lags[lo])) * 10) / 10;
  };
  return { files: names.length, parsed: rows.length, reviewNamed: names.filter((n) => /review/i.test(n)).length, reviewNamedTyped: rev.length, requests: req.length, answers: ans.length, paired: lags.length, lagP50: q(0.5), lagP95: q(0.95), lagMax: lags.length ? lags[lags.length - 1] : null, unanswered: unanswered.length, newestUnanswered: unanswered.slice(-8) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '_docs/agent-mailbox';
  const names = readdirSync(dir).filter((n) => /^\d{8}T\d{4}Z-/.test(n)).sort();
  console.log(JSON.stringify(stats(names), null, 2));
}
