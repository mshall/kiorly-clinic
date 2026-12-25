// Preflight limits and automatic abort for every scale run (Part V2 section 27). Local tooling only: it never touches a cloud account,
// so spend is 0 by construction and the limit exists to make that a checked fact, not an assumption.
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { existsSync } from 'node:fs';

export const MIN_FREE_GB = 10;      // brief: under 10 GB free, do not install or write anything heavy
export const STOP_FREE_GB = 8;      // under 8 GB free, stop and report
export const TIERS = Object.freeze({
  t10k: { patients: 10_000, providers: 100 },
  t100k: { patients: 100_000, providers: 1_000 },
  t1m: { patients: 1_000_000, providers: 10_000 },
  t10m: { patients: 10_000_000, providers: 100_000 },
});
/** Hard caps per stage. Larger work needs an explicit flag AND still passes the preflight; t10m never loads. */
export const DEFAULT_LIMITS = Object.freeze({
  maxGenerateRecords: 1_000_000,   // full streaming generation up to 1m by default (10m is sampled unless allowGenerate10m)
  maxLoadRecords: 100_000,         // in-process load; 1m needs allowLoad1m and a heap check
  maxQueries: 50_000,
  maxRuntimeSeconds: 120,
  maxConcurrency: 4,
  maxWriteBytes: 0,                // nothing is written by default; datasets are streamed and digested
  spendUsd: 0,
  bytesPerLoadedRecord: 700,       // conservative estimate for the three index maps, checked against the measured value afterwards
});

// macOS keeps user data on the Data volume; on Linux (CI runners) `/System/Volumes/Data` does not exist, so fall back to `/` (W443:
// without this the free-disk probe returned null on Linux and the preflight refused every run there).
export function freeDiskGb(path = existsSync('/System/Volumes/Data') ? '/System/Volumes/Data' : '/') {
  try {
    const out = execFileSync('df', ['-k', path], { encoding: 'utf8' }).trim().split('\n').pop().split(/\s+/);
    return Number(out[3]) / 1024 / 1024;
  } catch { return null; }
}

export class AbortError extends Error { constructor(reason) { super(reason); this.name = 'AbortError'; this.reason = reason; } }

/** A budget the hot loops poll. When it trips the run is ABORTED (never reported as a pass). */
export class Budget {
  constructor(limits, clock = () => Date.now()) { this.limits = limits; this.clock = clock; this.start = clock(); this.ticks = 0; this.aborted = null; }
  tick(every = 1024) {
    if (++this.ticks % every !== 0) return;
    if ((this.clock() - this.start) / 1000 > this.limits.maxRuntimeSeconds) { this.aborted = 'runtime-budget'; throw new AbortError(`runtime budget ${this.limits.maxRuntimeSeconds}s exceeded`); }
  }
  elapsedSeconds() { return (this.clock() - this.start) / 1000; }
}

/**
 * Decide, before doing anything, whether a stage may run. Returns { ok, plan, reasons }.
 * stage: 'generate' | 'load' | 'query'. Never throws; callers must not proceed when ok is false.
 */
export function preflight({ tier, stage, records, limits = {}, env = {}, freeGb = freeDiskGb(), heapLimitBytes = null, concurrency = 1 }) {
  const L = { ...DEFAULT_LIMITS, ...limits };
  const reasons = [];
  if (!TIERS[tier]) reasons.push(`unknown tier ${tier}`);
  if (freeGb !== null && freeGb < STOP_FREE_GB) reasons.push(`STOP: ${freeGb.toFixed(1)} GB free is under ${STOP_FREE_GB} GB`);
  else if (freeGb !== null && freeGb < MIN_FREE_GB) reasons.push(`${freeGb.toFixed(1)} GB free is under ${MIN_FREE_GB} GB, no heavy work`);
  if (freeGb === null) reasons.push('free disk space unknown, refusing');
  if (concurrency > L.maxConcurrency) reasons.push(`concurrency ${concurrency} exceeds ${L.maxConcurrency}`);
  if (L.spendUsd !== 0) reasons.push('spend limit must be 0 for local tooling');
  if (stage === 'generate' && records > L.maxGenerateRecords && !env.allowGenerate10m) reasons.push(`generation of ${records} exceeds ${L.maxGenerateRecords}: sampled generation only`);
  if (stage === 'load') {
    if (tier === 't10m') reasons.push('t10m is never loaded locally (modeled only)');
    if (records > L.maxLoadRecords && !(env.allowLoad1m && records <= 1_000_000)) reasons.push(`loading ${records} exceeds ${L.maxLoadRecords}`);
    const need = records * L.bytesPerLoadedRecord;
    const heap = heapLimitBytes ?? (process.memoryUsage().rss + os.freemem() * 0.25);
    if (need > heap * 0.5) reasons.push(`estimated ${(need / 1e6).toFixed(0)} MB would exceed half of the usable memory`);
  }
  if (stage === 'query' && records > L.maxQueries) reasons.push(`${records} queries exceed ${L.maxQueries}`);
  return { ok: reasons.length === 0, reasons, limits: L, freeGb };
}
