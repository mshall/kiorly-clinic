#!/usr/bin/env node
// S10 post-apply checker (Q-800). READ-ONLY: plain DNS, TLS handshake and HTTP GET against hostnames in a config file.
// No AWS API calls, no credentials, no request bodies, no secrets printed. Run by agents AFTER the founder's apply.
// Usage: node scripts/separation/s10-post-apply-check.mjs <targets.json> [--json] [--allow-placeholder]
// Exit: 0 all checks pass, 1 at least one check failed, 2 usage, malformed config, or placeholder/missing config status
// (a PLACEHOLDER_UNVERIFIED or status-less config only runs with --allow-placeholder; its results are never evidence).
// Evidence label: results are DEPLOYED_TEST evidence only when the config holds real TEST hosts (not PLACEHOLDER_UNVERIFIED).
// TLS minimum protocol is judged on the NEGOTIATED protocol only (no downgrade probe).
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'TXT'];
const PROTOCOLS = ['TLSv1', 'TLSv1.1', 'TLSv1.2', 'TLSv1.3'];
const HOST_RE = /^(?=.{1,253}$)([a-z0-9*]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const MAX_BODY = 64 * 1024;
// Only a refused or reset connection proves the origin does not serve directly; DNS, TLS and timeout errors prove nothing.
const REFUSED_CODES = ['ECONNREFUSED', 'ECONNRESET'];

export class ConfigError extends Error {}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStrArr = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string');

export function parseConfig(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new ConfigError('config is not valid JSON'); }
  if (!isObj(raw)) throw new ConfigError('config must be an object');
  if (raw.version !== 1) throw new ConfigError('config.version must be 1');
  const timeoutMs = raw.timeoutMs ?? 5000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) throw new ConfigError('timeoutMs must be an integer 100..30000');
  if (!Array.isArray(raw.targets) || raw.targets.length === 0) throw new ConfigError('targets must be a non-empty array');
  const names = new Set();
  for (const [i, t] of raw.targets.entries()) {
    const at = `targets[${i}]`;
    if (!isObj(t)) throw new ConfigError(`${at} must be an object`);
    if (typeof t.name !== 'string' || !t.name) throw new ConfigError(`${at}.name required`);
    if (names.has(t.name)) throw new ConfigError(`${at}.name duplicated`);
    names.add(t.name);
    if (typeof t.host !== 'string' || !HOST_RE.test(t.host)) throw new ConfigError(`${at}.host must be a hostname`);
    if (t.dns === undefined && t.tls === undefined && t.edge === undefined && t.origin === undefined) throw new ConfigError(`${at} needs at least one of dns, tls, edge, origin`);
    if (t.dns !== undefined) {
      if (!isObj(t.dns) || !DNS_TYPES.includes(t.dns.type) || !isStrArr(t.dns.expect) || t.dns.expect.length === 0) throw new ConfigError(`${at}.dns needs type (${DNS_TYPES.join('|')}) and non-empty expect[]`);
      if (t.dns.match !== undefined && !['exact', 'subset'].includes(t.dns.match)) throw new ConfigError(`${at}.dns.match must be exact|subset`);
    }
    if (t.tls !== undefined) {
      if (!isObj(t.tls)) throw new ConfigError(`${at}.tls must be an object`);
      if (t.tls.port !== undefined && (!Number.isInteger(t.tls.port) || t.tls.port < 1 || t.tls.port > 65535)) throw new ConfigError(`${at}.tls.port invalid`);
      if (t.tls.minProtocol !== undefined && !PROTOCOLS.includes(t.tls.minProtocol)) throw new ConfigError(`${at}.tls.minProtocol invalid`);
      if (t.tls.minDaysValid !== undefined && (typeof t.tls.minDaysValid !== 'number' || t.tls.minDaysValid < 0)) throw new ConfigError(`${at}.tls.minDaysValid invalid`);
      if (t.tls.sanIncludes !== undefined && !isStrArr(t.tls.sanIncludes)) throw new ConfigError(`${at}.tls.sanIncludes must be string[]`);
      if (t.tls.issuerContains !== undefined && typeof t.tls.issuerContains !== 'string') throw new ConfigError(`${at}.tls.issuerContains must be a string`);
    }
    if (t.edge !== undefined) {
      if (!isObj(t.edge) || !Number.isInteger(t.edge.status)) throw new ConfigError(`${at}.edge.status (integer) required`);
      if (t.edge.path !== undefined && (typeof t.edge.path !== 'string' || !t.edge.path.startsWith('/'))) throw new ConfigError(`${at}.edge.path must start with /`);
      const hm = t.edge.headerMarker;
      if (hm !== undefined && (!isObj(hm) || typeof hm.name !== 'string' || typeof hm.equals !== 'string')) throw new ConfigError(`${at}.edge.headerMarker needs name and equals`);
      if (t.edge.bodyMarker !== undefined && typeof t.edge.bodyMarker !== 'string') throw new ConfigError(`${at}.edge.bodyMarker must be a string`);
    }
    if (t.origin !== undefined) {
      const o = t.origin;
      if (!isObj(o) || typeof o.url !== 'string' || !['refused', 'no-leak'].includes(o.expect)) throw new ConfigError(`${at}.origin needs url and expect (refused|no-leak)`);
      let u; try { u = new URL(o.url); } catch { throw new ConfigError(`${at}.origin.url invalid`); }
      if (u.protocol !== 'https:') throw new ConfigError(`${at}.origin.url must be https`);
      if (!HOST_RE.test(u.hostname)) throw new ConfigError(`${at}.origin.url must use a DNS hostname (no IP literal or single-label host)`);
      if (u.username || u.password) throw new ConfigError(`${at}.origin.url must not contain credentials`);
      if (o.refusedStatuses !== undefined && !(Array.isArray(o.refusedStatuses) && o.refusedStatuses.every(Number.isInteger))) throw new ConfigError(`${at}.origin.refusedStatuses must be integer[]`);
      if (o.leakMarkers !== undefined && !(isStrArr(o.leakMarkers) && o.leakMarkers.every((m) => m !== ''))) throw new ConfigError(`${at}.origin.leakMarkers must be non-empty string[]`);
      if (o.expect === 'no-leak' && !(Array.isArray(o.leakMarkers) && o.leakMarkers.length > 0)) throw new ConfigError(`${at}.origin.leakMarkers required (non-empty) for no-leak`);
    }
    if (t.isolation !== undefined) {
      const s = t.isolation;
      if (!isObj(s) || (s.mustNotContain !== undefined && !isStrArr(s.mustNotContain)) || (s.mustNotContainFromTargets !== undefined && !isStrArr(s.mustNotContainFromTargets))) throw new ConfigError(`${at}.isolation invalid`);
      if (t.edge === undefined) throw new ConfigError(`${at}.isolation needs an edge section`);
      const nc = s.mustNotContain ?? []; const nf = s.mustNotContainFromTargets ?? [];
      if (nc.some((m) => m === '')) throw new ConfigError(`${at}.isolation.mustNotContain entries must be non-empty`);
      if (nc.length + nf.length === 0) throw new ConfigError(`${at}.isolation must list at least one marker or target`);
    }
  }
  for (const [i, t] of raw.targets.entries()) {
    for (const n of t.isolation?.mustNotContainFromTargets ?? []) {
      if (!names.has(n)) throw new ConfigError(`targets[${i}].isolation references unknown target`);
    }
  }
  return { status: raw.status ?? null, timeoutMs, targets: raw.targets };
}

export function withTimeout(promise, ms, label) {
  let timer;
  const t = new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error(`timeout after ${ms}ms (${label})`), { code: 'ETIMEOUT' })), ms); });
  return Promise.race([promise, t]).finally(() => clearTimeout(timer));
}

const row = (target, check, ok, detail) => ({ target, check, ok, detail });
// Never echo error messages (they can carry paths or values); only the code or a bounded timeout text.
const errDetail = (e) => (e && (e.code === 'ETIMEOUT' ? e.message : `error ${e.code ?? e.name ?? 'unknown'}`)) || 'error';
const normFor = (type) => (type === 'TXT' ? (s) => s : (s) => s.toLowerCase().replace(/\.$/, ''));
const incomplete = (r) => r?.truncated === true || r?.complete === false;
const protoRank = (p) => PROTOCOLS.indexOf(p);

async function checkDns(t, deps, ms) {
  const { type, expect, match = 'exact' } = t.dns;
  let got;
  try { got = await withTimeout(deps.resolve(t.host, type), ms, 'dns'); } catch (e) { return row(t.name, 'dns', false, errDetail(e)); }
  const norm = normFor(type);
  const g = (got ?? []).map(norm);
  const e = expect.map(norm);
  const key = (a) => [...a].sort().join('\u0000');
  const ok = match === 'subset' ? e.every((x) => g.includes(x)) : key(g) === key(e);
  // TXT values can carry verification tokens: never print them; other record types are public names or addresses.
  const mismatch = type === 'TXT' ? `got ${g.length} record(s), expected ${e.length}` : `got [${g.join(' ')}] expected [${e.join(' ')}]`;
  return row(t.name, 'dns', ok, ok ? `${type} ${match} match (${g.length} records)` : `${type} ${match} mismatch: ${mismatch}`);
}

async function checkTls(t, deps, ms, now) {
  const { port = 443, minProtocol = 'TLSv1.2', minDaysValid = 14, sanIncludes = [], issuerContains } = t.tls;
  let c;
  try { c = await withTimeout(deps.tlsProbe(t.host, port, { timeoutMs: ms }), ms, 'tls'); } catch (e) { return [row(t.name, 'tls', false, errDetail(e))]; }
  const out = [];
  const from = Date.parse(c.validFrom), to = Date.parse(c.validTo);
  if (Number.isNaN(from) || Number.isNaN(to)) {
    out.push(row(t.name, 'tls.validity', false, 'certificate dates unreadable'));
  } else {
    const days = (to - now) / 86400000;
    const ok = from <= now && days >= minDaysValid;
    out.push(row(t.name, 'tls.validity', ok, `not-after ${new Date(to).toISOString()}, ${days.toFixed(1)} days left (min ${minDaysValid})${from > now ? ', not yet valid' : ''}`));
  }
  out.push(row(t.name, 'tls.trusted', c.authorized === true, c.authorized === true ? 'chain verified by system trust store' : `chain not verified (${c.authorizationError ?? 'unknown'})`));
  const sans = (c.subjectAltNames ?? []).map((s) => s.toLowerCase());
  const missing = sanIncludes.filter((s) => !sans.includes(s.toLowerCase()));
  out.push(row(t.name, 'tls.san', missing.length === 0, missing.length === 0 ? `SAN contains ${sanIncludes.length} expected name(s)` : `SAN missing [${missing.join(' ')}]`));
  if (issuerContains !== undefined) {
    const hay = (c.issuerChain ?? []).map((i) => `${i.cn ?? ''} ${i.o ?? ''}`.toLowerCase());
    const ok = hay.some((h) => h.includes(issuerContains.toLowerCase()));
    out.push(row(t.name, 'tls.issuer', ok, ok ? `issuer chain (${hay.length}) contains expected issuer` : 'expected issuer not in chain'));
  }
  const pok = protoRank(c.protocol) !== -1 && protoRank(c.protocol) >= protoRank(minProtocol);
  out.push(row(t.name, 'tls.protocol', pok, `negotiated ${c.protocol ?? 'unknown'} (min ${minProtocol})`));
  return out;
}

function fetchEdge(t, deps, ms) {
  return withTimeout(deps.httpGet({ url: `https://${t.host}${t.edge.path ?? '/'}`, servername: t.host, timeoutMs: ms }), ms, 'edge');
}

async function checkOrigin(t, deps, ms) {
  const o = t.origin;
  let res;
  try { res = await withTimeout(deps.httpGet({ url: o.url, servername: new URL(o.url).hostname, timeoutMs: ms }), ms, 'origin'); } catch (e) {
    // Only an explicitly refused or reset connection proves a direct request is not served. DNS, TLS, config
    // and timeout errors prove nothing (a typo'd host would otherwise pass), so they FAIL for both modes.
    if (o.expect === 'refused' && REFUSED_CODES.includes(e?.code)) return row(t.name, 'origin', true, `direct access not served (${errDetail(e)})`);
    return row(t.name, 'origin', false, `origin unreachable or inconclusive (${errDetail(e)})`);
  }
  const body = res.body ?? '';
  const hdrs = Object.values(res.headers ?? {}).map(String);
  const leaked = (o.leakMarkers ?? []).filter((m) => m && (body.includes(m) || hdrs.some((h) => h.includes(m))));
  if (leaked.length) return row(t.name, 'origin', false, `origin leaks ${leaked.length} marker(s) on direct access (status ${res.status})`);
  if (incomplete(res)) return row(t.name, 'origin', false, `origin body truncated or incomplete (status ${res.status}); leak check inconclusive`);
  if (o.expect === 'refused') {
    const refused = o.refusedStatuses ?? [401, 403];
    const ok = refused.includes(res.status);
    return row(t.name, 'origin', ok, ok ? `direct access refused with ${res.status}` : `direct access returned ${res.status}, expected one of [${refused.join(' ')}] or a refused connection`);
  }
  return row(t.name, 'origin', true, `no-leak: status ${res.status}, 0 markers`);
}

export async function runChecks(config, deps, { now = deps.now?.() ?? Date.now() } = {}) {
  const ms = config.timeoutMs;
  const rows = [];
  const edgeBodies = new Map();
  for (const t of config.targets) {
    if (t.dns) rows.push(await checkDns(t, deps, ms));
    if (t.tls) rows.push(...await checkTls(t, deps, ms, now));
    if (t.edge) {
      try {
        const r = await fetchEdge(t, deps, ms);
        edgeBodies.set(t.name, { body: r.body ?? '', incomplete: incomplete(r) });
        rows.push(row(t.name, 'edge.status', r.status === t.edge.status, `status ${r.status}, expected ${t.edge.status}`));
        const hm = t.edge.headerMarker;
        if (hm) {
          const v = Object.entries(r.headers ?? {}).find(([k]) => k.toLowerCase() === hm.name.toLowerCase())?.[1];
          rows.push(row(t.name, 'edge.header', v !== undefined && String(v) === hm.equals, v === undefined ? `header ${hm.name} absent` : `header ${hm.name} ${String(v) === hm.equals ? 'matches' : 'differs'}`));
        }
        if (t.edge.bodyMarker !== undefined) {
          const m = t.edge.bodyMarker;
          const body = r.body ?? '';
          const ok = m === '' ? body.trim() === '' && !incomplete(r) : body.includes(m);
          rows.push(row(t.name, 'edge.body', ok, m === '' ? (ok ? 'body empty as expected' : 'body not empty or incomplete, expected empty') : (ok ? 'body marker present' : `body marker absent${incomplete(r) ? ' (body truncated)' : ''}`)));
        }
      } catch (e) { rows.push(row(t.name, 'edge', false, errDetail(e))); }
    }
    if (t.origin) rows.push(await checkOrigin(t, deps, ms));
  }
  for (const t of config.targets) {
    if (!t.isolation) continue;
    const edge = edgeBodies.get(t.name);
    if (edge === undefined) { rows.push(row(t.name, 'isolation', false, 'edge response unavailable, cannot verify isolation')); continue; }
    if (edge.incomplete) { rows.push(row(t.name, 'isolation', false, 'edge body truncated or incomplete, cannot verify isolation')); continue; }
    const { body } = edge;
    const forbidden = [...(t.isolation.mustNotContain ?? [])];
    let unusable = 0;
    for (const other of t.isolation.mustNotContainFromTargets ?? []) {
      const om = config.targets.find((x) => x.name === other)?.edge?.bodyMarker;
      if (typeof om === 'string' && om !== '') forbidden.push(om); else unusable++;
    }
    if (unusable > 0) { rows.push(row(t.name, 'isolation', false, `${unusable} referenced target(s) have no non-empty edge.bodyMarker, cannot verify isolation`)); continue; }
    if (forbidden.length === 0) { rows.push(row(t.name, 'isolation', false, 'no markers to check, isolation not verified')); continue; }
    const hits = forbidden.filter((m) => body.includes(m));
    rows.push(row(t.name, 'isolation', hits.length === 0, hits.length === 0 ? `no foreign content (${forbidden.length} marker(s) checked)` : `${hits.length} foreign marker(s) served`));
  }
  if (rows.length === 0) rows.push(row('-', 'config', false, 'no checks were run'));
  const failed = rows.filter((r) => !r.ok).length;
  return { rows, failed, exitCode: failed ? 1 : 0 };
}

export function formatTable(rows) {
  const w = [Math.max(6, ...rows.map((r) => r.target.length)), Math.max(5, ...rows.map((r) => r.check.length))];
  const line = (a, b, c, d) => `${a.padEnd(w[0])}  ${b.padEnd(w[1])}  ${c.padEnd(4)}  ${d}`;
  return [line('TARGET', 'CHECK', 'RES', 'DETAIL'), ...rows.map((r) => line(r.target, r.check, r.ok ? 'PASS' : 'FAIL', r.detail))].join('\n');
}

export async function realDeps() {
  const dns = await import('node:dns/promises');
  const tls = await import('node:tls');
  const https = await import('node:https');
  const http = await import('node:http');
  return {
    resolve: async (host, type) => {
      const r = new dns.Resolver({ timeout: 3000, tries: 1 });
      const out = await r.resolve(host, type);
      return type === 'TXT' ? out.map((x) => x.join('')) : out;
    },
    tlsProbe: (host, port, { timeoutMs }) => new Promise((resolve, reject) => {
      const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: timeoutMs }, () => {
        const cert = s.getPeerCertificate(true);
        const issuerChain = []; const seen = new Set();
        for (let c = cert; c && c.fingerprint256 && !seen.has(c.fingerprint256); c = c.issuerCertificate) {
          seen.add(c.fingerprint256);
          issuerChain.push({ cn: c.issuer?.CN, o: c.issuer?.O });
        }
        const san = (cert.subjectaltname ?? '').split(',').map((x) => x.trim()).filter((x) => x.startsWith('DNS:')).map((x) => x.slice(4));
        const res = { protocol: s.getProtocol(), validFrom: cert.valid_from, validTo: cert.valid_to, subjectAltNames: san, issuerChain, authorized: s.authorized, authorizationError: s.authorizationError ? String(s.authorizationError) : undefined };
        s.end(); resolve(res);
      });
      s.on('timeout', () => { s.destroy(); reject(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })); });
      s.on('error', reject);
    }),
    httpGet: ({ url, servername, timeoutMs }) => new Promise((resolve, reject) => {
      const u = new URL(url);
      const lib = u.protocol === 'https:' ? https : http;
      const req = lib.get(u, { servername, timeout: timeoutMs, headers: { 'user-agent': 's10-post-apply-check/1', accept: '*/*' } }, (res) => {
        const chunks = []; let n = 0; let finished = false; let truncated = false;
        // complete is true only when the whole response arrived and was not cut by us or by an early close.
        const done = () => { if (finished) return; finished = true; resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8'), truncated, complete: res.complete === true && !truncated }); };
        res.on('data', (d) => { n += d.length; if (n <= MAX_BODY) chunks.push(d); else { truncated = true; res.destroy(); } });
        res.on('end', done); res.on('close', done);
      });
      req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })));
      req.on('error', reject);
    }),
    now: () => Date.now(),
  };
}

export async function main(argv, { deps, out = (s) => process.stdout.write(`${s}\n`), err = (s) => process.stderr.write(`${s}\n`), readFile = (p) => readFileSync(p, 'utf8') } = {}) {
  const args = argv.filter((a) => !a.startsWith('--'));
  const json = argv.includes('--json');
  const allowPlaceholder = argv.includes('--allow-placeholder');
  const unknownFlag = argv.some((a) => a.startsWith('--') && a !== '--json' && a !== '--allow-placeholder');
  if (args.length !== 1 || unknownFlag) { err('usage: s10-post-apply-check.mjs <targets.json> [--json] [--allow-placeholder]'); return 2; }
  let config;
  try { config = parseConfig(readFile(args[0])); } catch (e) {
    err(e instanceof ConfigError ? `config error: ${e.message}` : 'cannot read config file'); return 2;
  }
  const placeholder = typeof config.status !== 'string' || config.status === '' || config.status === 'PLACEHOLDER_UNVERIFIED';
  if (placeholder) {
    if (!allowPlaceholder) { err('config error: status missing or PLACEHOLDER_UNVERIFIED; refusing to run (use --allow-placeholder; results are never evidence)'); return 2; }
    err('WARNING: placeholder config (PLACEHOLDER_UNVERIFIED or no status); results are not evidence.');
  }
  const result = await runChecks(config, deps ?? await realDeps());
  out(json ? JSON.stringify({ exitCode: result.exitCode, failed: result.failed, configStatus: config.status, rows: result.rows }, null, 2) : formatTable(result.rows));
  out(`${result.rows.length - result.failed} passed, ${result.failed} failed`);
  return result.exitCode;
}

function isEntrypoint() {
  if (!process.argv[1]) return false;
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}

if (isEntrypoint()) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, () => { process.stderr.write('internal error\n'); process.exitCode = 2; });
}
