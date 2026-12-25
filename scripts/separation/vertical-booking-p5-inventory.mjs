#!/usr/bin/env node
// D09 wave 6 step P5 (W531): READ-ONLY static inventory of every reference to the vertical booking table across the repos that could touch it.
// It runs `git grep` against a ref (default origin/main) of each root: nothing is checked out, written or executed.
//
//   node scripts/separation/vertical-booking-p5-inventory.mjs --root marketplace=/path/to/repo[@ref] --root provider=... --root platform=... [--zero marketplace] [--list] [--json]
//
// Token classes: table-access = the Prisma delegate `verticalBooking`, the model/table name `VerticalBooking` (also quoted in SQL) and `vertical_booking`; the rest are NOT table access:
// owner-port (`.of('VerticalBooking')`, the signed read of the OWNER: permitted after P5), comment (a comment-only line), event (VerticalBookingHeld, VerticalBookingHold, VerticalBookingHoldResolved), label (VERTICAL_BOOKING, VERTICAL_BOOKINGS), derived (any other identifier that merely contains the words).
// Path classes: migration-history (immutable, never counted), docs, registry (boundaries, ratchets, model maps), schema, test, code.
// `--zero <root>`: P5 gate "zero readers and writers": exit 1 if that root still has a table-access token in schema, registry, test or code. `--lists`: also report whether the platform
// ownership lists (owner-reads.port) still name the delegate under the MARKETPLACE tokens (they must not after P5). Exit 0 clean, 1 gate failed, 2 usage.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const TOKEN = /[A-Za-z_]*[Vv]ertical_?[Bb]ooking[A-Za-z_]*/g;
const EVENT = new Set(['VerticalBookingHeld', 'VerticalBookingHold', 'VerticalBookingHoldResolved']);
const LABEL = new Set(['VERTICAL_BOOKING', 'VERTICAL_BOOKINGS']);
const ACCESS = new Set(['verticalBooking', 'VerticalBooking', 'vertical_booking']);

export const tokenClass = (t) => (EVENT.has(t) ? 'event' : LABEL.has(t) ? 'label' : ACCESS.has(t) ? 'table-access' : 'derived');
export function pathClass(f) {
  if (/(^|\/)prisma\/(split\/[^/]+\/)?migrations\//.test(f) || /(^|\/)migrations\/[^/]+\/migration\.sql$/.test(f) || /\/baseline\//.test(f)) return 'migration-history';
  if (/\.(md|mdx)$/.test(f) || /(^|\/)(_docs|Docs|docs)\//.test(f)) return 'docs';
  if (/schema\.prisma$/.test(f)) return 'schema';
  if (/(boundaries|ratchet)\/.*\.json$/.test(f) || /model-databases\.json$/.test(f) || /handle-reads-.*\.json$/.test(f)) return 'registry';
  if (/\.(spec|test)\.[cm]?[jt]sx?$/.test(f) || /\/(test|tests|e2e|test-two-service)\//.test(f)) return 'test';
  return 'code';
}

export function scan(path, ref, run = spawnSync) {
  const r = run('git', ['-C', path, 'grep', '-n', '-I', '-i', '-E', 'vertical_?booking', ref, '--', '.', ':(exclude)package-lock.json', ':(exclude)*.lock'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0 && r.status !== 1) throw new Error(`git grep failed in ${path}: ${String(r.stderr).split('\n')[0]}`);
  const hits = [];
  for (const line of String(r.stdout).split('\n')) {
    const m = /^[^:]+:([^:]+):(\d+):(.*)$/.exec(line);
    if (!m) continue;
    const [, file, ln, text] = m;
    const comment = /^\s*(\/\/|\*|\/\*|#|--)/.test(text);
    for (const t of new Set(text.match(TOKEN) ?? [])) {
      // the signed owner read port is the PERMITTED form after P5 (the provider owns the table); a comment line is not access
      const cls = comment ? 'comment' : t === 'VerticalBooking' && /\.of\(\s*['"]VerticalBooking['"]\s*\)/.test(text) && !/["`]VerticalBooking["`]/.test(text.replace(/\.of\(\s*['"]VerticalBooking['"]\s*\)/g, '')) ? 'owner-port' : tokenClass(t);
      hits.push({ file, line: Number(ln), token: t, tokenClass: cls, pathClass: pathClass(file) });
    }
  }
  return hits;
}

/** Does the platform ownership file still list the delegate under a MARKETPLACE array? (text read of the file at the ref) */
export function platformLists(path, ref, run = spawnSync) {
  const r = run('git', ['-C', path, 'show', `${ref}:src/common/ports/owner-reads.port.ts`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) return null;
  const t = String(r.stdout);
  const block = (name) => { const i = t.indexOf(`export const ${name}`); if (i < 0) return ''; const j = t.indexOf('as const', i); return t.slice(i, j < 0 ? undefined : j); };
  return { marketplaceDelegates: /'verticalBooking'/.test(block('MARKETPLACE_OWNED_DELEGATES')), marketplaceAccessOps: /\bverticalBooking:/.test(block('MARKETPLACE_OWNED_ACCESS_OPS')), providerDelegates: /'verticalBooking'/.test(block('PROVIDER_OWNED_DELEGATES')) };
}

export function summarise(rootName, hits) {
  const counts = {};
  for (const h of hits) { const k = `${h.pathClass}/${h.tokenClass}`; counts[k] = (counts[k] ?? 0) + 1; }
  const blocking = hits.filter((h) => h.tokenClass === 'table-access' && ['schema', 'registry', 'test', 'code'].includes(h.pathClass));
  return { root: rootName, total: hits.length, counts, blocking };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2); const roots = []; const zero = new Set(); let list = false, json = false, lists = false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--root') { const [n, rest] = a[++i].split('='); const [p, ref = 'origin/main'] = rest.split('@'); roots.push({ n, p, ref }); }
    else if (a[i] === '--zero') zero.add(a[++i]); else if (a[i] === '--list') list = true; else if (a[i] === '--json') json = true; else if (a[i] === '--lists') lists = true;
  }
  if (!roots.length) { console.error('usage: --root name=path[@ref] ... [--zero name] [--list] [--lists] [--json]'); process.exit(2); }
  let fail = false; const out = [];
  for (const r of roots) {
    const s = summarise(r.n, scan(r.p, r.ref));
    const entry = { ...s, ref: r.ref, zeroGate: zero.has(r.n) ? (s.blocking.length === 0 ? 'PASS' : 'FAIL') : 'n/a', platformLists: lists ? platformLists(r.p, r.ref) : undefined };
    if (entry.zeroGate === 'FAIL') fail = true;
    if (entry.platformLists && zero.has(r.n) && (entry.platformLists.marketplaceDelegates || entry.platformLists.marketplaceAccessOps)) { entry.zeroGate = 'FAIL'; fail = true; }
    out.push(entry);
  }
  if (json) console.log(JSON.stringify(out, null, 2));
  else for (const e of out) {
    console.log(`${e.root}@${e.ref}: ${e.total} token hits, ${e.blocking.length} table-access in schema/registry/test/code, zero gate ${e.zeroGate}`);
    for (const [k, v] of Object.entries(e.counts).sort()) console.log(`  ${k.padEnd(34)} ${v}`);
    if (e.platformLists) console.log(`  platform lists: ${JSON.stringify(e.platformLists)}`);
    if (list) for (const h of e.blocking) console.log(`    ${h.pathClass.padEnd(8)} ${h.file}:${h.line} ${h.token}`);
  }
  process.exit(fail ? 1 : 0);
}
