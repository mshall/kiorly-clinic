// Qualification run for one dataset tier with honest stage labels. Usage:
//   node tools/passport-qualify/v2/scale-run.mjs --tier t10k [--queries 20000] [--out evidence/scale-t10k.json] [--allow-load-1m] [--allow-generate-10m]
//   node tools/passport-qualify/v2/scale-run.mjs --compare before.json after.json     (refuses unless dataset digest and query seed match)
// Stage labels (never mixed): GENERATED, GENERATED_SAMPLE, LOADED, QUERIED, SUSTAINED, MODELED. MODELED is never a pass.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { performance } from 'node:perf_hooks';
import { TIERS, DEFAULT_LIMITS, Budget, AbortError, preflight } from './lib/preflight.mjs';
import { percentile, seedOf, mix } from './lib/prng.mjs';
import { digest, record, orgKey, seedFor, DATASET_VERSION, stream } from './dataset.mjs';

const ABORTED = 'ABORTED';
export async function runTier(tier, opts = {}) {
  const limits = { ...DEFAULT_LIMITS, ...(opts.limits || {}) };
  const out = { tool: 'passport-qualify/v2/scale-run', dataset_version: DATASET_VERSION, tier, spec: TIERS[tier], synthetic: true, started: opts.now ?? new Date().toISOString(), node: process.version, limits, stages: [], not_measured: [] };
  const budget = new Budget(limits, opts.clock);
  const env = { allowLoad1m: !!opts.allowLoad1m, allowGenerate10m: !!opts.allowGenerate10m };
  const T = TIERS[tier];
  try {
    // ---- GENERATED
    const full = T.patients <= limits.maxGenerateRecords || env.allowGenerate10m;
    const stride = full ? 1 : Math.ceil(T.patients / limits.maxGenerateRecords);
    const pg = preflight({ tier, stage: 'generate', records: full ? T.patients : Math.floor(T.patients / stride), limits, env: { allowGenerate10m: true }, freeGb: opts.freeGb });
    if (!pg.ok) { out.stages.push({ stage: 'GENERATED', status: ABORTED, reasons: pg.reasons }); return finish(out, budget); }
    const t0 = performance.now();
    const g = digestWithBudget(tier, stride, budget);
    const genMs = performance.now() - t0;
    // determinism proof: an independent re-digest of the first 10k records must equal the prefix digest of a second pass
    const a = digest(tier, { limit: Math.min(10_000, T.patients) }).digest; const b = digest(tier, { limit: Math.min(10_000, T.patients) }).digest;
    out.stages.push({ stage: full ? 'GENERATED' : 'GENERATED_SAMPLE', status: a === b ? 'PASS' : 'FAIL', records: g.records, of: T.patients, stride, digest: g.digest, prefix_10k_digest: a, planned_duplicate_nids: g.plannedDuplicateNids, serialized_bytes_streamed_not_stored: g.bytes, records_per_second: Math.round(g.records / (genMs / 1000)), note: full ? 'full tier streamed, nothing written to disk' : `sample: every ${stride}th record; the remaining ${T.patients - g.records} are not generated and any claim about them is MODELED` });

    // ---- LOADED + QUERIED (in-process indexes)
    const pl = preflight({ tier, stage: 'load', records: T.patients, limits, env, freeGb: opts.freeGb });
    if (!pl.ok) {
      out.stages.push({ stage: 'LOADED', status: 'NOT_RUN', reasons: pl.reasons, note: 'not a failure: guarded by preflight, see MODELED' });
      out.stages.push({ stage: 'QUERIED', status: 'NOT_RUN', reasons: ['requires LOADED'] });
    } else {
      const heap0 = process.memoryUsage().heapUsed;
      const byLocal = new Map(); const byNid = new Map(); const byPhone = new Map(); let dupNid = 0; let dupLocal = 0;
      const lt0 = performance.now();
      for (const r of stream(tier)) {
        budget.tick();
        const k = orgKey(r.org, r.localNo);
        if (byLocal.has(k)) dupLocal += 1; else byLocal.set(k, r.pid);
        if (byNid.has(r.nid)) dupNid += 1; else byNid.set(r.nid, r.pid);
        byPhone.set(r.phone, (byPhone.get(r.phone) || 0) + 1);
      }
      const loadMs = performance.now() - lt0; const heapDelta = Math.max(0, process.memoryUsage().heapUsed - heap0);
      const planned = g.plannedDuplicateNids;
      out.stages.push({ stage: 'LOADED', status: dupLocal === 0 && dupNid === planned ? 'PASS' : 'FAIL', records: T.patients, where: 'in-process Maps (not a database)', load_seconds: +(loadMs / 1000).toFixed(2), heap_bytes_delta_approx: heapDelta, measured_bytes_per_record: Math.round(heapDelta / T.patients), duplicate_local_numbers: dupLocal, duplicate_national_ids_found: dupNid, duplicate_national_ids_planned: planned, shared_family_phones: [...byPhone.values()].filter((c) => c > 1).length });

      const Q = Math.min(opts.queries ?? 20_000, limits.maxQueries);
      const qseed = seedOf(`${opts.querySeed ?? 'q1'}|${tier}`);
      const lat = []; let hits = 0; let violations = 0; let failures = 0;
      for (let q = 0; q < Q; q += 1) {
        budget.tick(256);
        const i = mix(qseed, q, 7) % T.patients; const r = record(tier, i);
        const t = process.hrtime.bigint();
        const own = byLocal.get(orgKey(r.org, r.localNo));
        const other = byLocal.get(orgKey((r.org + 1) % T.providers, r.localNo)); // same number in another tenant must not resolve
        const fam = byPhone.get(r.phone);
        lat.push(Number(process.hrtime.bigint() - t) / 1e6);
        if (own === i) hits += 1; else failures += 1;
        if (other !== undefined) violations += 1;
        if (fam === undefined) failures += 1;
      }
      lat.sort((x, y) => x - y);
      out.stages.push({ stage: 'QUERIED', status: failures === 0 && violations === 0 ? 'PASS' : 'FAIL', queries: Q, query_seed: opts.querySeed ?? 'q1', hit_rate: +(hits / Q).toFixed(6), failure_rate: +(failures / Q).toFixed(6), access_violations: violations, latency_ms: { p50: pct(lat, 50), p95: pct(lat, 95), p99: pct(lat, 99) }, where: 'in-process lookups only: says nothing about HTTP, database contention or network' });
    }
    // ---- SUSTAINED never run here
    out.stages.push({ stage: 'SUSTAINED', status: 'UNVERIFIED', note: 'No sustained load was run. Needs a hosted AWS TEST load with synthetic tenants and a budget; command: not started (no authorised hosted load harness in this tool).' });
    // ---- MODELED
    out.stages.push(modeled(tier, out.stages.find((s) => s.stage === 'LOADED' && s.status === 'PASS')));
    out.not_measured = ['queue_lag', 'index_freshness', 'database_contention', 'hosted_P99', 'cost_in_currency (no price inputs supplied)'].map((m) => ({ metric: m, status: 'UNVERIFIED', reason: 'needs the hosted stack; the in-process run has no queue, index service or database' }));
  } catch (e) {
    if (e instanceof AbortError) out.stages.push({ stage: 'ABORT', status: ABORTED, reason: e.reason, note: 'automatic abort: the run is not a pass' }); else throw e;
  }
  return finish(out, budget);
}
const pct = (arr, p) => +percentile(arr, p).toFixed(4);
function digestWithBudget(tier, stride, budget) { return digest(tier, { stride }, () => budget.tick()); }
function modeled(tier, loaded) {
  const bytes = loaded?.measured_bytes_per_record ?? DEFAULT_LIMITS.bytesPerLoadedRecord;
  const rows = Object.entries(TIERS).map(([t, v]) => ({ tier: t, patients: v.patients, estimated_index_memory_mb: Math.round((v.patients * bytes) / 1e6), estimated_serialized_gb: +((v.patients * 70) / 1e9).toFixed(3) }));
  return { stage: 'MODELED', status: 'MODELED', formula: 'memory = patients x measured bytes per loaded record; storage = patients x ~70 bytes per serialized line', basis_bytes_per_record: bytes, basis: loaded ? `measured at ${tier}` : 'default constant, not measured', rows, note: 'A model is not a passed test. No P99 or throughput is extrapolated.' };
}
function finish(out, budget) {
  out.elapsed_seconds = +budget.elapsedSeconds().toFixed(2);
  const bad = out.stages.filter((s) => ['FAIL'].includes(s.status));
  out.verdict = bad.length ? 'FAIL' : out.stages.some((s) => s.status === ABORTED) ? ABORTED : 'FIXTURE_TESTED_LOCAL';
  out.verdict_note = 'Local in-process evidence only (FIXTURE_TESTED). SUSTAINED, hosted latency, queue lag, index freshness and database contention are UNVERIFIED.';
  return out;
}

export function compare(before, after) {
  const key = (r) => r.stages.find((s) => s.stage.startsWith('GENERATED'))?.digest;
  const q = (r) => r.stages.find((s) => s.stage === 'QUERIED');
  if (before.tier !== after.tier || key(before) !== key(after)) return { ok: false, reason: 'different dataset (tier or digest): not an equal-workload comparison' };
  const qb = q(before); const qa = q(after);
  if (!qb || !qa || qb.query_seed !== qa.query_seed || qb.queries !== qa.queries) return { ok: false, reason: 'different query workload (seed or count)' };
  const d = (a, b) => +(b - a).toFixed(4);
  return { ok: true, tier: after.tier, dataset_digest: key(after), queries: qa.queries, delta_ms: { p50: d(qb.latency_ms.p50, qa.latency_ms.p50), p95: d(qb.latency_ms.p95, qa.latency_ms.p95), p99: d(qb.latency_ms.p99, qa.latency_ms.p99) }, delta_failure_rate: d(qb.failure_rate, qa.failure_rate), delta_access_violations: qa.access_violations - qb.access_violations };
}

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--compare')) {
    const i = process.argv.indexOf('--compare');
    const r = compare(JSON.parse(readFileSync(process.argv[i + 1], 'utf8')), JSON.parse(readFileSync(process.argv[i + 2], 'utf8')));
    console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
  }
  const tier = arg('tier', 't10k');
  const res = await runTier(tier, { queries: Number(arg('queries', 20000)), allowLoad1m: process.argv.includes('--allow-load-1m'), allowGenerate10m: process.argv.includes('--allow-generate-10m') });
  const outPath = arg('out', null);
  if (outPath) { mkdirSync(dirname(outPath), { recursive: true }); writeFileSync(outPath, JSON.stringify(res, null, 1) + '\n'); }
  for (const s of res.stages) console.log(`${s.stage.padEnd(16)} ${s.status}${s.records ? ` records=${s.records}` : ''}${s.latency_ms ? ` p50=${s.latency_ms.p50} p95=${s.latency_ms.p95} p99=${s.latency_ms.p99}ms` : ''}${s.reasons ? ` ${s.reasons.join('; ')}` : ''}`);
  console.log(`verdict ${res.verdict} in ${res.elapsed_seconds}s`);
  process.exit(res.verdict === 'FAIL' ? 1 : 0);
}
