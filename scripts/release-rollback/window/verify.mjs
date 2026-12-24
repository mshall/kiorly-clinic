#!/usr/bin/env node
// G13 window: mechanical checks over the captured state files (host-state.sh output before and after a case step). Never inferred, never edited by hand.
//   verify.mjs --before <host.txt> --after <host.txt> [--changed-keys A,B | --equal-baseline] [--untouched name1,name2] [--probe-summary <json> --probe-service <name>] [--out <file>]
// Checks: only the expected release.env keys changed (or all equal for a rollback to baseline), every *_TAG pinned, untouched containers keep id and StartedAt,
// the probed service never lost an answer. Exit 0 all PASS, 6 any FAIL, 3 bad input. Evidence label: BUILT, FIXTURE_TESTED by rr-window.test.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PINNED_TAG } from '../rr-lib.mjs';

export function parseHostState(text) {
  const containers = {}; const env = {}; let release = null;
  for (const line of text.split('\n')) {
    const [t, ...r] = line.trim().split(/\s+/);
    if (t === 'C' && r.length >= 4) containers[r[0]] = { id: r[1], startedAt: r[2], image: r.slice(3).join(' ') };
    else if (t === 'E' && r[0]?.includes('=')) { const i = r[0].indexOf('='); env[r[0].slice(0, i)] = r[0].slice(i + 1); }
    else if (t === 'R') release = r[0];
  }
  return { containers, env, release };
}

export function verifyHostState(before, after, o = {}) {
  const checks = []; const add = (id, ok, detail) => checks.push({ id, status: ok ? 'PASS' : 'FAIL', detail });
  const keys = [...new Set([...Object.keys(before.env), ...Object.keys(after.env)])].filter((k) => before.env[k] !== after.env[k]).sort();
  if (o.equalBaseline) add('release-env-equals-baseline', keys.length === 0, keys.length ? `differs: ${keys.join(',')}` : 'release.env tag keys identical to the baseline');
  else if (o.changedKeys) { const want = [...o.changedKeys].sort(); add('only-expected-keys-changed', JSON.stringify(keys) === JSON.stringify(want), `changed ${JSON.stringify(keys)}, expected ${JSON.stringify(want)}`); }
  const unpinned = Object.entries(after.env).filter(([k, v]) => /_TAG$/.test(k) && !PINNED_TAG.test(v)).map(([k, v]) => `${k}=${v}`);
  add('all-tags-pinned', unpinned.length === 0, unpinned.length ? `unpinned: ${unpinned.join(', ')}` : 'every *_TAG is a pinned sha');
  for (const n of o.untouched ?? []) {
    const b = before.containers[n]; const a = after.containers[n];
    add(`untouched:${n}`, !!b && !!a && b.id === a.id && b.startedAt === a.startedAt, !b || !a ? `${n} missing (before ${!!b}, after ${!!a})` : b.id === a.id && b.startedAt === a.startedAt ? `same id and StartedAt` : `changed id or StartedAt`);
  }
  if (o.probe && o.probeService) {
    const s = o.probe[o.probeService];
    add(`probe:${o.probeService}`, !!s && s.probes > 0 && s.ok200 === s.probes, s ? `${s.ok200}/${s.probes} answered 200 (noAnswer ${s.noAnswer}, non200 ${s.non200})` : 'no probe data');
  }
  return { ok: checks.every((c) => c.status === 'PASS'), checks };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  try {
    const b = parseHostState(readFileSync(opt('--before'), 'utf8')); const a = parseHostState(readFileSync(opt('--after'), 'utf8'));
    if (!Object.keys(b.env).length || !Object.keys(a.env).length) throw new Error('state file has no release.env tag lines');
    const r = verifyHostState(b, a, { changedKeys: opt('--changed-keys') ? opt('--changed-keys').split(',') : undefined, equalBaseline: args.includes('--equal-baseline'), untouched: opt('--untouched') ? opt('--untouched').split(',') : [], probe: opt('--probe-summary') ? JSON.parse(readFileSync(opt('--probe-summary'), 'utf8')) : undefined, probeService: opt('--probe-service') });
    const text = `${JSON.stringify(r, null, 2)}\n`; if (opt('--out')) writeFileSync(opt('--out'), text);
    for (const c of r.checks) console.log(`${c.status} ${c.id}: ${c.detail}`);
    process.exit(r.ok ? 0 : 6);
  } catch (e) { console.error(`verify: ${e.message}`); process.exit(3); }
}
