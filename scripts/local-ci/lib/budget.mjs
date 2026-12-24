import os from 'node:os';
import { sh } from './util.mjs';

/** Memory the OS can hand out without hurting the machine. os.freemem() on macOS counts only never-used pages (it read 87 MiB on a
 *  healthy 64 GiB machine), so on macOS use kern.memorystatus_level (percent of memory available, the figure memory_pressure prints). */
export function availableMemMiB() {
  if (os.platform() === 'darwin') { const r = sh('sysctl', ['-n', 'kern.memorystatus_level']); const pct = Number(r.stdout.trim()); if (r.status === 0 && pct > 0 && pct <= 100) return (os.totalmem() / 2 ** 20) * (pct / 100); }
  return os.freemem() / 2 ** 20;
}
// Per-device admission: concurrency and memory budgets. Pure function so it is testable; the worker passes real numbers.
export const DEFAULT_BUDGET = { maxConcurrentJobs: 1, jobPeakMemMiB: 1500, reserveMemMiB: 2048, maxLoadPerCore: null };
/** returns { admit:boolean, reason } */
export function admit({ running, freeMemMiB, load1, cpus }, cfg = {}) {
  const b = { ...DEFAULT_BUDGET, ...cfg };
  if (running >= b.maxConcurrentJobs) return { admit: false, reason: `concurrency ${running}/${b.maxConcurrentJobs}` };
  if (freeMemMiB < b.jobPeakMemMiB + b.reserveMemMiB) return { admit: false, reason: `memory ${Math.round(freeMemMiB)} MiB free < ${b.jobPeakMemMiB + b.reserveMemMiB} MiB needed` };
  if (b.maxLoadPerCore != null && load1 / cpus > b.maxLoadPerCore) return { admit: false, reason: `load ${load1.toFixed(1)} over ${b.maxLoadPerCore}/core` };
  return { admit: true, reason: 'ok' };
}
