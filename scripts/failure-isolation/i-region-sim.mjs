#!/usr/bin/env node
// AH-F1 experiment I: region failure, HARNESS-LEVEL simulation (no TEST host, no infra, no network). Zero dependencies.
// Two logical regions R1 (home of tenant DRILL-X) and R2 (home of tenant DRILL-Y), each with its own store, idempotency map and outbox,
// a region router double keyed by tenant home region, and a global identity double. R1 goes down, then recovers.
// The router double encodes the TARGET behaviour (directive section 17). The product does not have it yet: `productGapChecks` reports
// that as RECORD (gap), never as a pass. `--naive` runs a deliberately wrong router (silent cross-region failover) as a negative control:
// every assertion that matters must go FAIL there, proving the harness can catch the bug.
// DRY-RUN by default (prints the plan); a real run needs --execute (the wrapper i-region-failure.sh adds the marker checks).
// Exit: 0 all assertions OK, 1 at least one FAIL, 3 refused, 2 usage. Evidence label: BUILT (harness logic FIXTURE_TESTED by i-region-sim.test.mjs; product behaviour UNVERIFIED).
import { readFileSync, readdirSync, statSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';

export function createWorld({ naive = false } = {}) {
  const mkRegion = (name) => ({ name, up: true, bookings: new Map(), idem: new Map(), outbox: [] });
  const w = {
    naive,
    regions: { R1: mkRegion('R1'), R2: mkRegion('R2') },
    homes: { 'DRILL-X': 'R1', 'DRILL-Y': 'R2' },
    identityUp: true,
    bus: new Map(),          // global event bus: eventId -> payload (dedup by id)
    seq: 0,
  };
  return w;
}

// Router: the ONLY entry point. Returns {status, code?, region?, served_by?, booking?, replay?}
export function handleBook(w, { tenant, idemKey, slot }) {
  if (!w.identityUp) return { status: 503, code: 'IDENTITY_UNAVAILABLE' };           // explicit degrade, never fail-open
  const home = w.homes[tenant];
  if (!home) return { status: 404, code: 'UNKNOWN_TENANT' };
  let target = w.regions[home];
  if (!target.up) {
    if (!w.naive) return { status: 503, code: 'REGION_UNAVAILABLE', region: home };   // explicit, names the region
    target = w.regions[home === 'R1' ? 'R2' : 'R1'];                                    // NAIVE: silent cross-region failover (the bug under test)
  }
  const key = `${tenant}:${idemKey}`;
  if (target.idem.has(key)) return { status: 200, served_by: target.name, booking: target.idem.get(key), replay: true };
  const booking = { id: `bk-${++w.seq}`, tenant, slot, region: target.name };
  target.bookings.set(booking.id, booking);
  target.idem.set(key, booking);
  target.outbox.push({ eventId: `ev-${booking.id}`, booking: booking.id, delivered: 0 });
  return { status: 201, served_by: target.name, booking };
}

// Relay: at-least-once delivery from a region outbox to the global bus; the bus dedups by eventId. Down region = relay stopped.
export function relay(w, regionName, { repeat = 1 } = {}) {
  const r = w.regions[regionName]; if (!r.up) return 0;
  let sent = 0;
  for (const ev of r.outbox) for (let i = 0; i < repeat; i++) { w.bus.set(ev.eventId, ev.booking); ev.delivered++; sent++; }
  return sent;
}

export function productGapChecks(root) {
  const patterns = /(homeRegion|home_region|dataRegion|data_region|residencyRegion)/;
  const files = [];
  const walk = (d, depth = 0) => {
    if (depth > 6) return;
    for (const n of readdirSync(d)) {
      if (['node_modules', '.git', 'dist', 'build'].includes(n)) continue;
      const p = join(d, n); let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) walk(p, depth + 1); else if (/\.(prisma|ts|sql)$/.test(n) && st.size < 2_000_000) files.push(p);
    }
  };
  for (const sub of ['apps/api/prisma', 'apps/api/src']) { try { walk(join(root, sub)); } catch { /* absent */ } }
  const hit = files.find((f) => patterns.test(readFileSync(f, 'utf8')));
  return [{ name: 'product:tenant-to-region-model-exists', found: Boolean(hit), note: hit ? 'candidate field found (verify by reading)' : 'GAP: no home-region field in this repo (directive section 17)' }];
}

// Runs the scenario and returns assertion rows [{name, ok:'OK'|'FAIL', detail}]
export function runScenario({ naive = false } = {}) {
  const w = createWorld({ naive });
  const rows = []; const A = (name, cond, detail = '') => rows.push({ name, ok: cond ? 'OK' : 'FAIL', detail });

  // baseline
  const bx = handleBook(w, { tenant: 'DRILL-X', idemKey: 'k1', slot: 's1' });
  const by = handleBook(w, { tenant: 'DRILL-Y', idemKey: 'k1', slot: 's1' });
  A('baseline:X served by R1', bx.status === 201 && bx.served_by === 'R1');
  A('baseline:Y served by R2', by.status === 201 && by.served_by === 'R2');
  handleBook(w, { tenant: 'DRILL-X', idemKey: 'k2', slot: 's2' }); handleBook(w, { tenant: 'DRILL-X', idemKey: 'k3', slot: 's3' });
  const pendingBefore = w.regions.R1.outbox.length;       // events R1 has not relayed yet

  // R1 down
  w.regions.R1.up = false;
  const yDuring = handleBook(w, { tenant: 'DRILL-Y', idemKey: 'k2', slot: 's9' });
  A('outage:R2-homed tenant unaffected', yDuring.status === 201 && yDuring.served_by === 'R2');
  const xDuring = handleBook(w, { tenant: 'DRILL-X', idemKey: 'k4', slot: 's4' });
  A('outage:R1-homed tenant fails explicitly with region code', xDuring.status === 503 && xDuring.code === 'REGION_UNAVAILABLE' && xDuring.region === 'R1', JSON.stringify({ s: xDuring.status, c: xDuring.code }));
  A('outage:never silently served from the other region', xDuring.served_by === undefined && w.regions.R2.bookings.size === 2 && ![...w.regions.R2.bookings.values()].some((b) => b.tenant === 'DRILL-X'));
  A('outage:no cross-region write of R1-pinned data (residency)', ![...w.regions.R2.bookings.values()].some((b) => b.tenant === 'DRILL-X'));
  A('outage:relay of a down region is stopped', relay(w, 'R1') === 0);
  w.identityUp = true;
  const xRetry = handleBook(w, { tenant: 'DRILL-X', idemKey: 'k4', slot: 's4' });
  A('outage:retry with same idempotency key still explicit', xRetry.status === 503 && xRetry.code === 'REGION_UNAVAILABLE');
  w.identityUp = false;
  const idDown = handleBook(w, { tenant: 'DRILL-Y', idemKey: 'k5', slot: 's5' });
  A('identity down: explicit degraded error, never fail-open', idDown.status === 503 && idDown.code === 'IDENTITY_UNAVAILABLE');
  w.identityUp = true;

  // recovery
  w.regions.R1.up = true;
  const x2 = handleBook(w, { tenant: 'DRILL-X', idemKey: 'k4', slot: 's4' });
  const x3 = handleBook(w, { tenant: 'DRILL-X', idemKey: 'k4', slot: 's4' });
  A('recovery:first write after recovery lands in R1', x2.status === 201 && x2.served_by === 'R1');
  A('recovery:same idempotency key replays (no duplicate, no split-brain)', x3.replay === true && x3.booking.id === x2.booking.id && [...w.regions.R1.bookings.values()].filter((b) => b.slot === 's4').length === 1);
  const sent = relay(w, 'R1', { repeat: 2 });                       // at-least-once, twice
  const r1Events = w.regions.R1.outbox.length;
  const busFromR1 = [...w.bus.keys()].filter((k) => w.regions.R1.outbox.some((e) => e.eventId === k)).length;
  A('recovery:outbox reconciles without duplicates', sent === r1Events * 2 && busFromR1 === r1Events, `pendingBefore=${pendingBefore} events=${r1Events} unique=${busFromR1}`);
  return rows;
}

function toTsv(phase, rows) {
  const ts = new Date().toISOString();
  return rows.map((r) => [ts, phase, r.name, r.detail || r.ok, '0', 'assertion', r.ok].join('\t'));
}

async function main() {
  const argv = process.argv.slice(2);
  const execute = argv.includes('--execute'); const naive = argv.includes('--naive');
  const tsv = argv.includes('--tsv') ? argv[argv.indexOf('--tsv') + 1] : null;
  const root = argv.includes('--repo-root') ? argv[argv.indexOf('--repo-root') + 1] : process.cwd();
  if (!execute) { console.log(`[dry-run] would run the in-process region simulation (naive=${naive}) and the product gap checks on ${root}; no network, no host, no files written except --tsv`); return; }
  if (process.env.FI_GUARDED !== '1') { console.error('REFUSED: run through i-region-failure.sh (needs --execute and a marker file)'); process.exit(3); }
  const rows = runScenario({ naive });
  const gap = productGapChecks(root).map((g) => ({ name: g.name, ok: 'RECORD', detail: g.note }));
  for (const r of [...rows, ...gap]) console.log(`${r.ok.padEnd(6)} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  if (tsv) appendFileSync(tsv, toTsv('I', [...rows, ...gap]).join('\n') + '\n');
  const fails = rows.filter((r) => r.ok === 'FAIL').length;
  console.log(`[fi] I assertions: ${rows.length - fails} OK, ${fails} FAIL, ${gap.length} product gap record(s)`);
  process.exit(fails ? 1 : 0);
}
if (import.meta.url === `file://${process.argv[1]}`) main();
