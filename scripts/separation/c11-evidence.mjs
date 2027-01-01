#!/usr/bin/env node
// AH-C2 criterion 11 (independent deployment) evidence emitter. Sibling of c03-evidence.mjs. Pure and offline:
// no database, no network, no AWS; reads local files, writes at most one new file. Never edits the manifest and never says MET.
//
// Input (results file): { runs: [{ direction: "provider-release"|"marketplace-release", logFile, logSha256, measuredAtUtc }],
//   meta: { environment: "TEST", shaSet: {<repo>: 40 hex}, verifiers: [{agent, session} x2, foreign family], command? } }
// Each run binds to a raw probe log (NDJSON, format c11-probe/1, path relative to the results file, sha256 recomputed):
//   line 1  {"kind":"header","format":"c11-probe/1","environment":"TEST","intervalMs":<=500,"releasedService":"provider-services"|"marketplace"}
//   then    {"t":"<ISO Z>","service":"marketplace"|"provider-services","status":<integer>}  (both services probed, non-decreasing time)
// Computed, never typed: other_service_non200_samples = non-200 samples of the service that was NOT released, summed over both runs;
// provider_outage_seconds_max = longest (first 200 after) minus (last 200 before) a non-200 stretch of provider-services in the
// provider-release run (conservative: includes the probe interval both sides). Fail closed (exit 1, no file): missing/duplicate/unknown
// direction, missing or edited log, non-TEST or mock header, header that disagrees with the direction, probe interval above 500 ms,
// a gap above 1 s in the other service samples (hidden failures), too few samples, an outage with no 200 before or after, malformed lines,
// typed measured values or times, stale/future measurement, placeholder or mismatching heads, unforeign verifiers.
// Usage: node scripts/separation/c11-evidence.mjs --results r.json --heads heads.json --out evidence/c11.json [--manifest m.json]
// Exit: 0 written, 1 refused (nothing written), 2 usage or unreadable input.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { validateRecord, checkAgainstRow } from './ah-c2-evidence-record.mjs';

export const CRITERION = 11;
export const DIRECTIONS = Object.freeze(['provider-release', 'marketplace-release']);
const RELEASED = { 'provider-release': 'provider-services', 'marketplace-release': 'marketplace' };
const OTHER = { 'provider-release': 'marketplace', 'marketplace-release': 'provider-services' };
export const DETAIL_TAG = 'c11-evidence/1 detail';
export const MAX_INTERVAL_MS = 500;
export const MAX_GAP_MS = 1000;
export const MIN_SAMPLES = 20;
export const RELEASE_MARGIN_MS = 5000; // log must span release-start/end plus this margin
export const MERGE_TOLERANCE_MS = 5000; // non-200 bursts this close are one disruption (flapping), not several short ones
export const MEASURED_LOG_TOLERANCE_MS = 300_000; // measuredAtUtc must fall within 5 min after the last probe sample (typing and hashing delay); an old log cannot be re-dated
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = join(HERE, '..', '..', '_docs', 'separation', 'ah-c2-manifest.json');
const HEX40 = /^[0-9a-f]{40}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const strictIso = (v) => { const m = typeof v === 'string' ? ISO.exec(v) : null; if (!m) return false; const [y, mo, d] = v.slice(0, 10).split('-').map(Number); const dt = new Date(Date.UTC(y, mo - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && !Number.isNaN(Date.parse(v)); };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const placeholder = (s) => /^(.)\1{39}$/.test(s);
export const sha256Hex = (b) => createHash('sha256').update(b).digest('hex');
const familyOf = (agent, families) => families.find((f) => f.prefixes.some((p) => String(agent).startsWith(p)))?.family ?? null;

/** Row 11 and policy from the manifest, or throws (fail closed). */
export function rowContext(manifest) {
  const row = Array.isArray(manifest?.rows) ? manifest.rows.find((r) => r.id === CRITERION) : undefined;
  const hours = manifest?.policy?.maxEvidenceAgeHours;
  if (!row || !Array.isArray(row.applicableRepos) || row.applicableRepos.length === 0) throw new Error('manifest has no usable row 11');
  if (!(Number.isFinite(hours) && hours > 0)) throw new Error('manifest policy.maxEvidenceAgeHours missing');
  if (!row.allowedEnvironments?.includes('TEST') || !row.requiredEvidenceKinds?.includes('MEASURED')) throw new Error('row 11 no longer asks for MEASURED evidence in TEST');
  const checks = row.threshold?.checks ?? [];
  const non200 = checks.find((c) => c.metric === 'other_service_non200_samples' && c.op === '==' && c.value === 0);
  const outage = checks.find((c) => c.metric === 'provider_outage_seconds_max' && c.op === '<=' && Number.isFinite(c.value));
  if (!non200 || !outage || checks.length !== 2) throw new Error('row 11 threshold changed shape; this tool only emits other_service_non200_samples == 0 and provider_outage_seconds_max <= N');
  const minVerifiers = row.verifierRequirement?.minVerifiers;
  const minForeign = row.verifierRequirement?.minForeignFamily;
  if (!(Number.isInteger(minVerifiers) && Number.isInteger(minForeign))) throw new Error('row 11 verifierRequirement missing');
  const authorFamilies = (row.authors ?? []).map((a) => familyOf(a.agent, manifest.policy.families ?? []));
  return { repos: row.applicableRepos, maxHours: hours, maxOutage: outage.value, minVerifiers, minForeign, authorFamilies: new Set(authorFamilies), families: manifest.policy.families ?? [], manifest };
}

/** Parses an IPv6 literal (with :: compression and optional dotted IPv4 tail) to 8 16-bit groups, or null. */
function parseIPv6(h) {
  let t = h;
  const v4 = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(t);
  if (v4) {
    const o = v4.slice(2).map(Number);
    if (o.some((x) => x > 255)) return null;
    t = `${v4[1]}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  if (!/^[0-9a-f:]+$/.test(t) || t.includes(':::')) return null;
  const halves = t.split('::');
  if (halves.length > 2) return null;
  const part = (x) => (x === '' ? [] : x.split(':'));
  const head = part(halves[0]); const tail = halves.length === 2 ? part(halves[1]) : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  const all = [...head, ...Array(halves.length === 2 ? fill : 0).fill('0'), ...tail];
  if (all.some((x) => !/^[0-9a-f]{1,4}$/.test(x))) return null;
  return all.map((x) => parseInt(x, 16));
}

/** True when a header targetHost cannot be a named TEST environment: loopback, RFC1918, CGNAT, link-local, private/link-local IPv6, numeric or hex IP forms, single-label names, and .localhost/.local/.internal/.lan/.home.arpa names. A dotted DNS name, or a public IPv4 literal, passes (a TEST box may be a bare public address). Same LOG_NOT_TEST contract as before. */
export function isNonTestHost(raw) {
  let h = String(raw).trim().toLowerCase();
  if (h === '') return true;
  const br = /^\[([^\]]*)\](?::\d+)?$/.exec(h);
  if (br) h = br[1]; else if ((h.match(/:/g) ?? []).length === 1) h = h.replace(/:\d+$/, '');
  h = h.replace(/\.$/, '');
  if (h.includes(':')) { // IPv6 literal
    const g = parseIPv6(h);
    if (!g) return true; // not a parseable IPv6 literal
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isNonTestHost(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`); // IPv4-mapped, dotted or hex
    if (g.every((x) => x === 0)) return true; // ::
    if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
    return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80; // fc00::/7 unique-local, fe80::/10 link-local
  }
  const labels = h.split('.');
  if (labels.every((l) => /^(0x[0-9a-f]+|\d+)$/.test(l))) { // numeric form: dotted quad, or decimal/hex/short forms
    if (labels.length !== 4 || labels.some((l) => !/^\d{1,3}$/.test(l) || Number(l) > 255)) return true;
    const [a, b] = labels.map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (labels.length < 2) return true; // localhost, single-label names
  return /\.(localhost|local|internal|lan|home\.arpa)$/.test(h);
}

/** Strict RFC 1123 host[:port] rule, shared textually by C11 and C12: no trimming (whitespace anywhere fails), 1-63 char alnum labels with inner hyphens only, no empty label, name <= 253, optional numeric port 1-65535. */
function isRfc1123HostPort(h) {
  const m = /^([^:]*)(?::([0-9]{1,5}))?$/.exec(h);
  if (!m || (m[2] !== undefined && !(Number(m[2]) >= 1 && Number(m[2]) <= 65535))) return false;
  return m[1].length >= 1 && m[1].length <= 253 && m[1].split('.').every((l) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(l));
}

/** True when a header targetHost is a bare hostname or IP literal with an optional port, no trimming: no userinfo, whitespace, slash, backslash, ?, #, scheme, trailing dot, empty or hyphen-edged label, non-ASCII character or out-of-range port, and no .test name (same named-host rule as C12; C11 still accepts public IP literals, C12 refuses every IP literal). */
export function isBareHostSyntax(raw) {
  const h = String(raw);
  const v6 = /^\[([0-9a-f:.]+)\](?::([0-9]{1,5}))?$/i.exec(h);
  if (v6) return v6[2] === undefined || (Number(v6[2]) >= 1 && Number(v6[2]) <= 65535); // IPv6 literal, bracketed
  if (/^[0-9a-f:.]+$/i.test(h) && (h.match(/:/g) ?? []).length >= 2) return true; // IPv6 literal, bare
  return isRfc1123HostPort(h) && !/\.test(:\d+)?$/i.test(h);
}

/** Parses and measures one probe log. Returns { err: {code,message} } or { other200Bad, outage, otherSamples, runId, endMs }. */
function measureLog(buf, direction, shaSet) {
  const bad = (code, message) => ({ err: { code, message } });
  const lines = buf.toString('utf8').split('\n').filter((l) => l.length > 0);
  let head; try { head = JSON.parse(lines[0] ?? ''); } catch { return bad('LOG_MALFORMED', 'first line is not a JSON header'); }
  if (!isObj(head) || head.kind !== 'header' || head.format !== 'c11-probe/1') return bad('LOG_MALFORMED', 'first line is not a c11-probe/1 header');
  if (head.environment !== 'TEST' || (head.mockOnly !== undefined && head.mockOnly !== false)) return bad('LOG_NOT_TEST', 'log header must declare environment TEST and no mock');
  if (head.releasedService !== RELEASED[direction]) return bad('LOG_DIRECTION_MISMATCH', `header releasedService ${head.releasedService} does not match ${direction}`);
  if (!(Number.isFinite(head.intervalMs) && head.intervalMs > 0 && head.intervalMs <= MAX_INTERVAL_MS)) return bad('PROBE_TOO_COARSE', `header intervalMs must be a number at most ${MAX_INTERVAL_MS}`);
  if (!isStr(head.runId) || !isStr(head.targetHost) || !isObj(head.shas)) return bad('LOG_UNBOUND', 'header needs runId, targetHost and shas (released SHA per service)');
  if (!isBareHostSyntax(head.targetHost) || isNonTestHost(head.targetHost)) return bad('LOG_NOT_TEST', `header targetHost ${head.targetHost} is a loopback, private, link-local or internal host, not a named TEST host`);
  for (const svc of ['marketplace', 'provider-services']) if (!HEX40.test(head.shas[svc] ?? '') || head.shas[svc] !== shaSet?.[svc]) return bad('LOG_SHA_MISMATCH', `header shas.${svc} is missing or differs from meta.shaSet.${svc}`);
  const released = []; const other = []; const markers = []; let last = -Infinity; let summary = null; let first = Infinity;
  for (const l of lines.slice(1)) {
    let o; try { o = JSON.parse(l); } catch { return bad('LOG_MALFORMED', 'a line is not JSON'); }
    if (summary) return bad('LOG_MALFORMED', 'lines after the summary trailer');
    if (isObj(o) && o.kind === 'summary') { summary = o; continue; }
    if (isObj(o) && o.kind === 'marker') {
      if (!['release-start', 'release-end'].includes(o.event) || !strictIso(o.t)) return bad('LOG_MALFORMED', 'a marker needs event release-start|release-end and ISO t');
      const t = Date.parse(o.t); if (t < last) return bad('LOG_MALFORMED', 'times go backwards');
      last = t; markers.push({ event: o.event, t }); continue;
    }
    if (!isObj(o) || !strictIso(o.t) || !Number.isInteger(o.status) || ![RELEASED[direction], OTHER[direction]].includes(o.service)) return bad('LOG_MALFORMED', 'a sample needs ISO t, known service and integer status (status 0 = timeout or connection error)');
    const t = Date.parse(o.t);
    if (t < last) return bad('LOG_MALFORMED', 'sample times go backwards');
    last = t; first = Math.min(first, t);
    (o.service === OTHER[direction] ? other : released).push({ t, ok: o.status === 200 });
  }
  if (other.length < MIN_SAMPLES || released.length < MIN_SAMPLES) return bad('TOO_FEW_SAMPLES', `need at least ${MIN_SAMPLES} samples of each service`);
  if (!summary) return bad('LOG_SUMMARY_MISSING', 'log has no summary trailer (declared sample and non-200 counts per service)');
  const actual = { samples: { [OTHER[direction]]: other.length, [RELEASED[direction]]: released.length }, non200: { [OTHER[direction]]: other.filter((x) => !x.ok).length, [RELEASED[direction]]: released.filter((x) => !x.ok).length } };
  if (JSON.stringify(summary.samples ?? null) !== JSON.stringify(actual.samples) && !['marketplace', 'provider-services'].every((k) => summary.samples?.[k] === actual.samples[k]) || !['marketplace', 'provider-services'].every((k) => summary.non200?.[k] === actual.non200[k])) return bad('LOG_COUNT_MISMATCH', `trailer counts ${JSON.stringify({ samples: summary.samples, non200: summary.non200 })} differ from the file content ${JSON.stringify(actual)}`);
  // gaps: both services, and the log start/end (an unknown is never zero)
  for (const [name, arr] of [[OTHER[direction], other], [RELEASED[direction], released]]) {
    if (arr[0].t - first > MAX_GAP_MS || last - arr[arr.length - 1].t > MAX_GAP_MS) return bad('PROBE_GAP', `${name} samples do not cover the log start and end within ${MAX_GAP_MS} ms`);
    for (let i = 1; i < arr.length; i++) if (arr[i].t - arr[i - 1].t > MAX_GAP_MS) return bad('PROBE_GAP', `gap above ${MAX_GAP_MS} ms in the ${name} samples; failures could hide in it (unknown is never zero)`);
  }
  const ms = markers.filter((m) => m.event === 'release-start'); const me = markers.filter((m) => m.event === 'release-end');
  if (ms.length !== 1 || me.length !== 1) return bad('MARKERS_MISSING', 'log needs exactly one release-start and one release-end marker');
  if (me[0].t < ms[0].t) return bad('MARKERS_MISSING', 'release-end is before release-start');
  if (ms[0].t - first < RELEASE_MARGIN_MS || last - me[0].t < RELEASE_MARGIN_MS) return bad('RELEASE_NOT_COVERED', `log must start at least ${RELEASE_MARGIN_MS / 1000} s before release-start and run at least ${RELEASE_MARGIN_MS / 1000} s after release-end`);
  // non-200 stretches of the released service; bursts closer than MERGE_TOLERANCE_MS are one disruption (flapping)
  const fails = released.map((x, i) => (x.ok ? -1 : i)).filter((i) => i >= 0);
  const groups = [];
  for (const i of fails) { const g = groups[groups.length - 1]; if (g && released[i].t - released[g.to].t <= MERGE_TOLERANCE_MS) g.to = i; else groups.push({ from: i, to: i }); }
  let outage = 0;
  for (const g of groups) {
    let before = null; for (let j = g.from - 1; j >= 0; j--) if (released[j].ok) { before = released[j].t; break; }
    let k = g.to + 1; while (k < released.length && !released[k].ok) k++;
    if (before === null || k >= released.length) return bad('OUTAGE_NOT_BOUNDED', 'a non-200 stretch of the released service has no 200 sample before or after it');
    if (released[g.from].t < ms[0].t - MAX_GAP_MS || released[g.to].t > me[0].t + MAX_GAP_MS) return bad('OUTAGE_OUTSIDE_RELEASE', 'a non-200 stretch of the released service lies outside the release-start..release-end window');
    outage = Math.max(outage, (released[k].t - before) / 1000);
  }
  return { other200Bad: actual.non200[OTHER[direction]], outage, otherSamples: other.length, runId: head.runId, endMs: last };
}

/** Returns { ok: true, evidence } or { ok: false, refusals: [{code, message}] }. opts: { now, ctx, heads, readOutput(path) -> Buffer } */
export function buildEvidence(input, opts) {
  const refusals = [];
  const refuse = (code, message) => refusals.push({ code, message });
  const { ctx } = opts;
  const now = opts.now instanceof Date ? opts.now : new Date(opts.now);
  if (!isObj(input)) return { ok: false, refusals: [{ code: 'BAD_INPUT', message: 'results input is not an object' }] };
  const meta = isObj(input.meta) ? input.meta : null;
  if (!meta) refuse('META_MISSING', 'input.meta is required');
  if (!Array.isArray(input.runs)) refuse('BAD_INPUT', 'input.runs must be an array');
  const listed = Array.isArray(input.runs) ? input.runs : [];

  const seen = new Set(); const runs = [];
  for (const r of listed) {
    if (!isObj(r) || !DIRECTIONS.includes(r.direction)) { refuse('DIRECTION_UNKNOWN', `direction "${r?.direction}" is not one of ${DIRECTIONS.join(', ')}`); continue; }
    if (seen.has(r.direction)) { refuse('DIRECTION_DUPLICATE', `direction ${r.direction} listed twice`); continue; }
    seen.add(r.direction); runs.push(r);
  }
  for (const d of DIRECTIONS) if (!seen.has(d)) refuse('DIRECTION_MISSING', `no run for ${d}`);

  const runIds = new Set(); let logEnd = null;
  let executed = Number.POSITIVE_INFINITY; let non200 = 0; let outageMax = 0; const detail = [];
  for (const r of runs) {
    if ('outageSeconds' in r || 'non200' in r || 'measured' in r) refuse('TYPED_MEASURED', `${r.direction}: outage and non-200 numbers are computed from the log, never typed`);
    if (!isStr(r.logFile) || !/^[0-9a-f]{64}$/.test(r.logSha256 ?? '')) refuse('LOG_MISSING', `${r.direction}: logFile and a 64-hex logSha256 of the raw probe log are required`);
    else {
      let buf; try { buf = opts.readOutput(r.logFile); } catch { buf = null; }
      if (!buf) refuse('LOG_MISSING', `${r.direction}: probe log ${r.logFile} cannot be read`);
      else if (sha256Hex(buf) !== r.logSha256) refuse('LOG_HASH_MISMATCH', `${r.direction}: sha256 of ${r.logFile} differs from logSha256`);
      else {
        const m = measureLog(buf, r.direction, isObj(meta?.shaSet) ? meta.shaSet : null);
        if (m.err) refuse(m.err.code, `${r.direction}: ${m.err.message}`);
        else {
          if (runIds.has(m.runId.trim().toLowerCase())) refuse('RUNID_DUPLICATE', `${r.direction}: runId ${m.runId} already used by the other direction`);
          runIds.add(m.runId.trim().toLowerCase()); logEnd = m.endMs;
          if (m.other200Bad > 0) refuse('OTHER_NON200', `${r.direction}: ${m.other200Bad} non-200 sample(s) of the other service`);
          non200 += m.other200Bad;
          if (r.direction === 'provider-release') { outageMax = Math.max(outageMax, m.outage); if (m.outage > ctx.maxOutage) refuse('OUTAGE_ABOVE_THRESHOLD', `Provider outage ${m.outage} s, need at most ${ctx.maxOutage}`); }
          detail.push({ direction: r.direction, logFile: r.logFile, logSha256: r.logSha256, otherSamples: m.otherSamples, otherNon200: m.other200Bad, releasedOutageSeconds: m.outage, measuredAtUtc: r.measuredAtUtc });
        }
      }
    }
    const ts = Date.parse(r.measuredAtUtc);
    if (!strictIso(r.measuredAtUtc)) refuse('BAD_TIMESTAMP', `${r.direction}.measuredAtUtc must be an ISO UTC time ending in Z`);
    else if (ts > now.getTime()) refuse('FUTURE_TIMESTAMP', `${r.direction}.measuredAtUtc is in the future`);
    else if ((now.getTime() - ts) / 3_600_000 > ctx.maxHours) refuse('STALE_TIMESTAMP', `${r.direction}.measuredAtUtc is older than ${ctx.maxHours} h`);
    else {
      executed = Math.min(executed, ts);
      if (logEnd !== null && ts < logEnd) refuse('MEASURED_BEFORE_LOG', `${r.direction}.measuredAtUtc is earlier than the last sample of its log`);
      else if (logEnd !== null && ts - logEnd > MEASURED_LOG_TOLERANCE_MS) refuse('MEASURED_LOG_GAP', `${r.direction}.measuredAtUtc is more than ${MEASURED_LOG_TOLERANCE_MS / 1000} s after the last sample of its log (the log window must end at the measurement)`);
    }
    if (logEnd !== null && (now.getTime() - logEnd) / 3_600_000 > ctx.maxHours) refuse('LOG_STALE', `${r.direction}: the log ends more than ${ctx.maxHours} h ago (evidence-age rule of the policy)`);
    logEnd = null;
  }

  if (meta) {
    if (meta.environment !== 'TEST') refuse('ENV_NOT_TEST', 'meta.environment must be exactly TEST (scratch and local runs are never criterion 11 evidence)');
    if (meta.mockOnly !== undefined && meta.mockOnly !== false) refuse('MOCK', 'meta.mockOnly must be absent or false');
    if ('executedAtUtc' in meta) refuse('TYPED_TIME', 'meta.executedAtUtc is refused: the time is derived from the per-run measuredAtUtc');
    if ('measured' in meta) refuse('TYPED_MEASURED', 'meta.measured is refused: the metrics are computed from the logs');
    if (meta.command !== undefined && !isStr(meta.command)) refuse('NO_COMMAND', 'meta.command, when given, must be a non-empty string');
    const vs = Array.isArray(meta.verifiers) ? meta.verifiers : [];
    const okV = vs.filter((v) => isObj(v) && isStr(v.agent) && isStr(v.session));
    if (okV.length !== vs.length || new Set(okV.map((v) => v.session)).size < ctx.minVerifiers) refuse('VERIFIERS_MISSING', `meta.verifiers needs at least ${ctx.minVerifiers} entries with agent and distinct session`);
    else if (new Set(okV.map((v) => v.agent)).size < ctx.minVerifiers) refuse('VERIFIERS_NOT_FOREIGN', `meta.verifiers needs ${ctx.minVerifiers} distinct agents, not one agent twice`);
    else {
      const fams = okV.map((v) => familyOf(v.agent, ctx.families));
      const foreign = okV.filter((v, i) => fams[i] !== null && !ctx.authorFamilies.has(fams[i]));
      if (foreign.length < ctx.minForeign) refuse('VERIFIERS_NOT_FOREIGN', `${foreign.length} verifier(s) of a family foreign to the row authors, need ${ctx.minForeign}`);
    }
  }

  if (!opts.heads) refuse('HEADS_REQUIRED', 'candidate heads are required (--heads); a self-declared shaSet is never accepted alone');
  if (meta && isObj(meta.shaSet)) for (const k of Object.keys(meta.shaSet)) if (!ctx.repos.includes(k)) refuse('SHASET_EXTRA', `meta.shaSet.${k} is not a row 11 repo`);
  const shaSet = {};
  for (const repo of ctx.repos) {
    const v = meta?.shaSet?.[repo];
    if (!HEX40.test(v ?? '') || placeholder(v)) refuse('SHASET_INVALID', `meta.shaSet.${repo} must be 40 lowercase hex and not a placeholder`);
    else { shaSet[repo] = v; if (opts.heads && opts.heads[repo] !== v) refuse('SHASET_MISMATCH', `meta.shaSet.${repo} differs from the supplied head`); }
    if (opts.heads && (!HEX40.test(opts.heads[repo] ?? '') || placeholder(opts.heads[repo]))) refuse('HEADS_INVALID', `supplied heads file has no valid head for ${repo}`);
  }
  if (refusals.length) return { ok: false, refusals };

  const executedAtUtc = new Date(executed).toISOString();
  const validUntilUtc = new Date(executed + ctx.maxHours * 3_600_000).toISOString();
  const exp = `other_service_non200_samples == 0 and provider_outage_seconds_max <= ${ctx.maxOutage}`;
  const evidence = {
    criterion: CRITERION, kind: 'MEASURED', environment: 'TEST', mockOnly: false, skipped: 0,
    command: isStr(meta.command) ? meta.command : '0.5 s probe logs of both releases (TEST window)',
    expected: exp, actual: exp, // shared ah-c2-evidence-record validator requires actual == expected; the measured numbers are in `measured`
    measured: { other_service_non200_samples: non200, provider_outage_seconds_max: outageMax }, shaSet, executedAtUtc, validUntilUtc,
    notes: `${DETAIL_TAG} ${JSON.stringify({
      tool: 'c11-evidence/1.0.0', runs: detail,
      verifiers: meta.verifiers.map((v) => ({ agent: v.agent, session: v.session })),
      operatorAssertions: ['mockOnly false', 'operator-attested: probe log is an operator-supplied file, header and trailer are self-declared, not signed by the TEST host'],
      note: 'Emitted from recorded probe logs; the logs are bound by sha256, runId, target host, released SHAs, release markers and a count trailer, but are not signed by the TEST host (single prober assumed, no multi-host clock-skew handling). Not a verdict. Criterion 11 is MET only when ah-c2-verify computes it with two independent verifiers. Restarts under load and the revoke test are separate TEST-window steps this file does not prove.',
    })}`,
  };
  const rErrs = [...validateRecord(evidence), ...checkAgainstRow(evidence, ctx.manifest, now).errs];
  if (rErrs.length) return { ok: false, refusals: rErrs.map((e) => ({ code: 'RECORD_INVALID', message: e })) };
  return { ok: true, evidence };
}

function arg(name, argv) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; }
function readJson(path) { return JSON.parse(readFileSync(resolve(path), 'utf8')); }

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const resultsPath = arg('--results', argv); const outPath = arg('--out', argv);
  if (!resultsPath || !outPath || !arg('--heads', argv)) { io.err('usage: c11-evidence.mjs --results results.json --heads heads.json --out evidence.json [--manifest m.json]\n'); return 2; }
  let input; let ctx; let heads;
  try { input = readJson(resultsPath); ctx = rowContext(readJson(arg('--manifest', argv) ?? DEFAULT_MANIFEST)); heads = readJson(arg('--heads', argv)); } catch (e) { io.err(`usage error: ${e.message}\n`); return 2; }
  const nowArg = arg('--now', argv);
  const testClock = process.env.KIORLY_C11_EVIDENCE_TEST === '1';
  if (nowArg !== undefined && !testClock) io.err('warning: --now ignored outside tests\n');
  const now = new Date(testClock && nowArg !== undefined ? nowArg : Date.now());
  if (Number.isNaN(now.getTime())) { io.err('usage error: --now is not a valid timestamp\n'); return 2; }
  if (existsSync(resolve(outPath))) { io.err('refused: output file already exists, never overwritten\n'); return 1; }
  const baseDir = dirname(resolve(resultsPath));
  const r = buildEvidence(input, { now, ctx, heads, readOutput: (p) => readFileSync(resolve(baseDir, p)) });
  if (!r.ok) { for (const x of r.refusals) io.err(`REFUSED ${x.code}: ${x.message}\n`); io.err('no evidence file written\n'); return 1; }
  const text = `${JSON.stringify(r.evidence, null, 2)}\n`;
  try { writeFileSync(resolve(outPath), text, { flag: 'wx' }); } catch (e) { io.err(`refused: cannot create output (${e.code ?? e.message})\n`); return 1; }
  io.out(`wrote ${basename(outPath)}\nsha256 ${sha256Hex(text)}\nmeasured ${JSON.stringify(r.evidence.measured)}\nLIMIT operator-attested: probe log binding is a hash plus self-declared header, not signed by the TEST host; a reviewer must confirm the probe ran against TEST\nstatus FIXTURE_TESTED tool; this file is evidence input, not a MET verdict\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
