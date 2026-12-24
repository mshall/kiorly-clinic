#!/usr/bin/env node
// G13 window: readiness probes while a release runs (verification points 2 and 4: the opposite service keeps answering). No dependencies, read-only GETs.
//   probe.mjs start --dir <d> --every 15 --url name=https://... [--url ...]     detached background loop, writes <d>/probe.tsv and <d>/probe.pid
//   probe.mjs stop  --dir <d>                                                     stops the loop, prints and writes <d>/probe-summary.json
//   probe.mjs summarize --file <probe.tsv>                                        pure summary (used by stop and by verify.mjs)
// TSV columns: utcTime, name, httpStatus (0 = no answer), milliseconds. Only https URLs on a .test. host are probed. Evidence label: BUILT, FIXTURE_TESTED by rr-window.test.mjs.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function summarize(tsv) {
  const by = {};
  for (const line of tsv.split('\n').filter(Boolean)) {
    const [, name, status, ms] = line.split('\t');
    const s = (by[name] ??= { probes: 0, ok200: 0, non200: 0, noAnswer: 0, maxMs: 0 });
    s.probes += 1; if (status === '200') s.ok200 += 1; else if (status === '0') s.noAnswer += 1; else s.non200 += 1;
    s.maxMs = Math.max(s.maxMs, Number(ms) || 0);
  }
  return by;
}
export const allowedUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /\.test\./.test(x.hostname); } catch { return false; } };

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const optAll = (n) => args.flatMap((a, i) => (a === n ? [args[i + 1]] : []));

async function loop(dir, every, urls) {
  const tsv = join(dir, 'probe.tsv');
  for (;;) {
    await Promise.all(urls.map(async ([name, url]) => {
      const t = Date.now(); let st = 0;
      try { st = (await fetch(url, { signal: AbortSignal.timeout(8000) })).status; } catch { st = 0; }
      appendFileSync(tsv, `${new Date().toISOString()}\t${name}\t${st}\t${Date.now() - t}\n`);
    }));
    await new Promise((r) => setTimeout(r, every * 1000));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cmd = args[0];
  if (cmd === 'summarize') { process.stdout.write(`${JSON.stringify(summarize(readFileSync(opt('--file'), 'utf8')), null, 2)}\n`); }
  else if (cmd === 'start') {
    const dir = resolve(opt('--dir') ?? ''); const every = Number(opt('--every') ?? 15);
    const urls = optAll('--url').map((s) => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]);
    if (!opt('--dir') || !urls.length || !(every >= 1) || urls.some(([n, u]) => !n || !allowedUrl(u))) { console.error('probe: --dir, --every >= 1 and --url name=https://<host>.test.<domain>/... are required'); process.exit(3); }
    mkdirSync(dir, { recursive: true });
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '_loop', '--dir', dir, '--every', String(every), ...urls.flatMap(([n, u]) => ['--url', `${n}=${u}`])], { detached: true, stdio: 'ignore' });
    child.unref(); writeFileSync(join(dir, 'probe.pid'), String(child.pid)); console.log(`probe started pid=${child.pid} dir=${dir}`);
  } else if (cmd === '_loop') {
    const urls = optAll('--url').map((s) => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]);
    loop(resolve(opt('--dir')), Number(opt('--every')), urls);
  } else if (cmd === 'stop') {
    const dir = resolve(opt('--dir') ?? ''); const pidFile = join(dir, 'probe.pid');
    if (existsSync(pidFile)) { try { process.kill(Number(readFileSync(pidFile, 'utf8'))); } catch { /* already gone */ } rmSync(pidFile); }
    const tsv = join(dir, 'probe.tsv'); const sum = summarize(existsSync(tsv) ? readFileSync(tsv, 'utf8') : '');
    writeFileSync(join(dir, 'probe-summary.json'), `${JSON.stringify(sum, null, 2)}\n`); console.log(JSON.stringify(sum));
  } else { console.error('usage: probe.mjs start|stop|summarize'); process.exit(2); }
}
