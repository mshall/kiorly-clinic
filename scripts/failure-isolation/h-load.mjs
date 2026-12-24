#!/usr/bin/env node
// AH-F1 experiment H load generator (runs on the RUNNER, never on the TEST host). Zero dependencies.
// One invocation = one phase: --phase baseline | step. DRY-RUN by default: prints the plan, sends nothing.
// A real run needs --execute (the wrapper h-tenant-overload.sh adds the lock/marker checks and passes --execute only when they hold).
// Hard caps in code (not overridable by flags): tenant A <= 20 rps, tenant B <= 2 rps, a phase <= 300 s, in-flight <= 200.
// Exit: 0 phase finished within limits, 10 stop condition met (B degraded: stop the whole experiment), 3 refused, 2 usage.
// Evidence label: BUILT (never executed against TEST).
import { readFileSync, appendFileSync } from 'node:fs';

export const CAPS = { maxRpsA: 20, maxRpsB: 2, maxPhaseSeconds: 300, maxInFlight: 200, timeoutMs: 10000 };
export const BAD_URL_RE = /(prod|huawei|live|pilot|kiorly\.com|clinic\.kiorly)/i;

export function percentile(values, p) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.max(0, Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1))];
}

export function summarize(results) {
  const lat = results.filter((r) => r.status >= 200 && r.status < 300).map((r) => r.ms);
  return {
    n: results.length,
    ok2xx: results.filter((r) => r.status >= 200 && r.status < 300).length,
    r429: results.filter((r) => r.status === 429).length,
    r429NoRetryAfter: results.filter((r) => r.status === 429 && !r.retryAfter).length,
    r5xx: results.filter((r) => r.status >= 500 && r.status < 600).length,
    errors: results.filter((r) => r.status === 0).length,   // timeout / connection error
    dropped: results.filter((r) => r.dropped).length,
    p95: percentile(lat, 95), p50: percentile(lat, 50),
  };
}

// Stop rule from the runbook: B p95 > 2x baseline, or any 5xx / error for B. (A reaching 20 rps ends the experiment normally.)
export function judgeB(baselineB, stepB) {
  const reasons = [];
  if (stepB.r5xx > 0) reasons.push(`B 5xx=${stepB.r5xx}`);
  if (stepB.errors > 0) reasons.push(`B errors=${stepB.errors}`);
  const ratio = baselineB.p95 && stepB.p95 ? stepB.p95 / baselineB.p95 : null;
  if (ratio !== null && stepB.n >= 10 && ratio > 2) reasons.push(`B p95 ratio ${ratio.toFixed(2)} > 2`);
  return { stop: reasons.length > 0, reasons, ratio };
}

export function rowsFor(phase, a, b, baselineB) {
  const ts = new Date().toISOString();
  const row = (name, status, expected, ok) => [ts, phase, name, status, '0', expected, ok].join('\t');
  const j = judgeB(baselineB ?? b, b);
  const rows = [
    row('B:errors+5xx', String(b.r5xx + b.errors), '0', b.r5xx + b.errors === 0 ? 'OK' : 'FAIL'),
    row('B:p95-ratio-vs-baseline', j.ratio === null ? 'n/a' : j.ratio.toFixed(2), '<=1.5', j.ratio === null ? 'RECORD' : j.ratio <= 1.5 ? 'OK' : 'FAIL'),
    row('A:429-with-Retry-After', `429=${a.r429} withoutRetryAfter=${a.r429NoRetryAfter}`, 'every 429 has Retry-After', a.r429NoRetryAfter === 0 ? (a.r429 > 0 ? 'OK' : 'RECORD') : 'FAIL'),
    row('A:5xx-and-errors', `5xx=${a.r5xx} errors=${a.errors}`, 'RECORD', 'RECORD'),
    row('A:achieved', `n=${a.n} dropped=${a.dropped}`, 'RECORD', 'RECORD'),
  ];
  return { rows, judgement: j };
}

function parseArgs(argv) {
  const o = { steps: [], execute: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--execute') o.execute = true;
    else if (k.startsWith('--')) o[k.slice(2)] = argv[++i];
    else { console.error(`unknown arg ${k}`); process.exit(2); }
  }
  return o;
}

async function oneRequest(spec, n, runId) {
  const t0 = performance.now();
  const headers = { ...spec.headers };
  if (spec.idemHeader) headers[spec.idemHeader] = `fi-${runId}-${spec.tag}-${n}`;
  try {
    const res = await fetch(spec.url, {
      method: spec.method, headers,
      body: spec.body ? spec.body.replaceAll('{{n}}', String(n)) : undefined,
      signal: AbortSignal.timeout(CAPS.timeoutMs),
    });
    await res.arrayBuffer();
    return { status: res.status, ms: performance.now() - t0, retryAfter: res.headers.has('retry-after') };
  } catch { return { status: 0, ms: performance.now() - t0, retryAfter: false }; }
}

function readHeaders(file) {
  if (!file) return {};
  return Object.fromEntries(readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const phase = o.phase ?? 'step';
  const rpsA = phase === 'baseline' ? 0 : Math.min(Number(o['a-rps'] ?? 0), CAPS.maxRpsA);
  const rpsB = Math.min(Number(o['b-rps'] ?? 1), CAPS.maxRpsB);
  const secs = Math.min(Number(o.seconds ?? 60), CAPS.maxPhaseSeconds);
  for (const [k, l] of [['a-label', o['a-label']], ['b-label', o['b-label']]]) {
    if (!l || !l.startsWith('DRILL-')) { console.error(`REFUSED: --${k} must start with DRILL- (synthetic tenants only)`); process.exit(3); }
  }
  for (const u of [o['a-url'], o['b-url']]) {
    if (!u || BAD_URL_RE.test(u)) { console.error('REFUSED: url missing or looks like a non-TEST environment'); process.exit(3); }
  }
  const plan = `phase=${phase} A=${rpsA}rps (${o['a-label']}) B=${rpsB}rps (${o['b-label']}) for ${secs}s caps=${JSON.stringify(CAPS)}`;
  if (!o.execute) { console.log(`[dry-run] would run: ${plan}`); return; }
  if (process.env.FI_GUARDED !== '1') { console.error('REFUSED: run through h-tenant-overload.sh (needs --execute and a marker file)'); process.exit(3); }
  const mk = (tag, url, hf, method, bodyFile, idem) => ({ tag, url, headers: readHeaders(hf), method: method ?? 'GET', body: bodyFile ? readFileSync(bodyFile, 'utf8') : null, idemHeader: idem });
  const A = mk('A', o['a-url'], o['a-header-file'], o['a-method'], o['a-body-file'], o['a-idem-header']);
  const B = mk('B', o['b-url'], o['b-header-file'], o['b-method'], o['b-body-file'], o['b-idem-header']);
  const runId = o['run-id'] ?? 'x';
  let baselineB = null;
  if (o['baseline-json']) { try { baselineB = JSON.parse(readFileSync(o['baseline-json'], 'utf8')); } catch { console.error('REFUSED: baseline json missing, run the baseline phase first'); process.exit(3); } }
  const resA = [], resB = []; let inFlight = 0, nA = 0, nB = 0, stopNow = null;
  const fire = (spec, sink, counter) => {
    if (inFlight >= CAPS.maxInFlight) { sink.push({ status: 0, ms: 0, dropped: true }); return; }
    inFlight++; oneRequest(spec, counter, runId).then((r) => { sink.push(r); }).finally(() => { inFlight--; });
  };
  const end = Date.now() + secs * 1000;
  const tickMs = 100; let accA = 0, accB = 0;
  await new Promise((resolve) => {
    const t = setInterval(() => {
      if (Date.now() >= end || stopNow) { clearInterval(t); resolve(); return; }
      accA += (rpsA * tickMs) / 1000; accB += (rpsB * tickMs) / 1000;
      while (accA >= 1) { accA -= 1; fire(A, resA, ++nA); }
      while (accB >= 1) { accB -= 1; fire(B, resB, ++nB); }
      // mid-phase guard: any B 5xx/error after at least 3 B samples stops the phase immediately
      const bs = summarize(resB);
      if (baselineB && bs.n >= 3 && (bs.r5xx > 0 || bs.errors > 0)) stopNow = 'B degraded';
    }, tickMs);
  });
  const settleEnd = Date.now() + CAPS.timeoutMs + 500;
  while (inFlight > 0 && Date.now() < settleEnd) await new Promise((r) => setTimeout(r, 100));
  const a = summarize(resA), b = summarize(resB);
  const out = { phase, rpsA, rpsB, secs, a, b, stopNow };
  console.log(JSON.stringify(out));
  if (o['out-json']) appendFileSync(o['out-json'], JSON.stringify(out) + '\n');
  if (o['write-baseline']) (await import('node:fs')).writeFileSync(o['write-baseline'], JSON.stringify(b));
  if (phase !== 'baseline' && o.tsv) {
    const { rows, judgement } = rowsFor(`H-A${rpsA}rps`, a, b, baselineB);
    appendFileSync(o.tsv, rows.join('\n') + '\n');
    if (judgement.stop || stopNow) { console.error(`STOP: ${[...judgement.reasons, stopNow].filter(Boolean).join('; ')}`); process.exit(10); }
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main();
