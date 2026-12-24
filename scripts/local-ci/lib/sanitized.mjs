// SANITIZED Local CI evidence (schema "kiorly.local-ci.evidence/1"): the only evidence form that may leave the device's private
// store (launch-gate probes, commit statuses, reports, public docs). It carries NO secrets, NO logs, NO source code, NO paths, NO URLs
// and NO findings: only identities (repo, exact commit, tree, profile id and hash), the names, results and durations of the checks,
// the runner identity, tool versions, a timestamp and an expiry. It is signed with the device key and re-verified by every consumer.
// Canonical description: _docs/governance/LOCAL_CI_EVIDENCE_FORMAT.md. Machine schema: scripts/local-ci/schema/evidence.schema.json.
// `verifySanitized` is PURE (all inputs passed in, no clock, no I/O): the same inputs always give the same verdict (reproducible).
import fs from 'node:fs';
import path from 'node:path';
import { canonical, sha256, CLASSES, KCI_VERSION, home } from './util.mjs';
import { signDoc, verifyDoc, verifySignature, readRegistry, activeDevice, readEvidence } from './evidence.mjs';

export const SCHEMA_ID = 'kiorly.local-ci.evidence/1';
export const CHECK_RESULTS = ['PASS', 'FAIL', 'NOT_RUN', 'ERROR', 'TIMEOUT', 'ABORTED'];
export const DOC_RESULTS = ['PASSED', 'FAILED'];
export const KINDS = ['branch', 'pr'];
export const DEFAULT_TTL_MS = 24 * 3600e3;
export const MAX_TTL_MS = 7 * 24 * 3600e3;
const SHA = /^[0-9a-f]{40}$/, HEX64 = /^[0-9a-f]{64}$/, REPO = /^[A-Za-z0-9][A-Za-z0-9._-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const NAME = /^[A-Za-z0-9][A-Za-z0-9 _.+-]{0,63}$/, ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/, VER = /^[A-Za-z0-9][A-Za-z0-9 ._+()-]{0,79}$/;
// anything that must never appear in a sanitized document (checked on every string value except the signature itself)
const LEAK = [
  [/\/(Users|home|private|var|tmp|etc|opt|root)\//, 'absolute path'], [/[A-Za-z]:\\/, 'windows path'], [/https?:\/\//i, 'url'], [/[\w.+-]+@[\w-]+\.[\w.-]+/, 'email address'],
  [/\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/, 'github token'], [/github_pat_[A-Za-z0-9_]{20,}/, 'github token'], [/\bAKIA[0-9A-Z]{16}\b/, 'cloud access key'],
  [/-----BEGIN [A-Z ]*(PRIVATE KEY|CERTIFICATE)/, 'key material'], [/\bxox[abpr]-[A-Za-z0-9-]{10,}/, 'chat token'], [/\bsk-[A-Za-z0-9]{20,}/, 'api key'], [/\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\./, 'jwt'],
];
const TOP = ['schema', 'kciVersion', 'repo', 'kind', 'head', 'base', 'tree', 'profile', 'result', 'classes', 'checks', 'runner', 'tools', 'sources', 'createdAt', 'expiresAt', 'signature'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function strings(v, out = [], key = '') { // every string value and every object key, except the signature block
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) { if (k === 'signature') continue; out.push(k); strings(x, out, k); }
  return out;
}
function onlyKeys(o, allowed, where, p) { for (const k of Object.keys(o)) if (!allowed.includes(k)) p.push(`MALFORMED: unknown field ${where}${k}`); for (const k of allowed) if (!(k in o)) p.push(`MALFORMED: missing field ${where}${k}`); }

/** Structural validation (the published schema, in code). Returns problem strings; empty = well formed. */
export function validateShape(doc) {
  const p = [];
  if (!isObj(doc)) return ['MALFORMED: not an object'];
  const need = doc.kind === 'branch' ? TOP.filter((k) => k !== 'base') : TOP;
  for (const k of Object.keys(doc)) if (!TOP.includes(k)) p.push(`MALFORMED: unknown field ${k}`);
  for (const k of need) if (!(k in doc)) p.push(`MALFORMED: missing field ${k}`);
  if (doc.schema !== SCHEMA_ID) p.push(`MALFORMED: schema must be ${SCHEMA_ID}`);
  if (typeof doc.kciVersion !== 'string' || !VER.test(doc.kciVersion)) p.push('MALFORMED: kciVersion');
  if (typeof doc.repo !== 'string' || !REPO.test(doc.repo)) p.push('MALFORMED: repo must be owner/name');
  if (!KINDS.includes(doc.kind)) p.push('MALFORMED: kind');
  if (!SHA.test(doc.head ?? '')) p.push('MALFORMED: head must be a 40-hex commit');
  if (doc.kind === 'pr' && !SHA.test(doc.base ?? '')) p.push('MALFORMED: base must be a 40-hex commit for kind pr');
  if (doc.kind === 'branch' && 'base' in doc) p.push('MALFORMED: base is only for kind pr');
  if (!SHA.test(doc.tree ?? '')) p.push('MALFORMED: tree must be a 40-hex tree id');
  if (!isObj(doc.profile)) p.push('MALFORMED: profile'); else { onlyKeys(doc.profile, ['id', 'hash'], 'profile.', p); if (!ID.test(doc.profile.id ?? '')) p.push('MALFORMED: profile.id'); if (!/^[0-9a-f]{16,64}$/.test(doc.profile.hash ?? '')) p.push('MALFORMED: profile.hash'); }
  if (!DOC_RESULTS.includes(doc.result)) p.push('MALFORMED: result');
  if (!Array.isArray(doc.classes) || doc.classes.length === 0) p.push('MALFORMED: classes must be a non-empty array');
  else doc.classes.forEach((c, i) => { if (!isObj(c)) { p.push(`MALFORMED: classes[${i}]`); return; } onlyKeys(c, ['class', 'result'], `classes[${i}].`, p); if (!CLASSES.includes(c.class)) p.push(`MALFORMED: classes[${i}].class`); if (!DOC_RESULTS.includes(c.result)) p.push(`MALFORMED: classes[${i}].result`); });
  if (!Array.isArray(doc.checks)) p.push('MALFORMED: checks must be an array');
  else doc.checks.forEach((c, i) => { if (!isObj(c)) { p.push(`MALFORMED: checks[${i}]`); return; } onlyKeys(c, ['class', 'name', 'result', 'durationMs'], `checks[${i}].`, p); if (!CLASSES.includes(c.class)) p.push(`MALFORMED: checks[${i}].class`); if (typeof c.name !== 'string' || !NAME.test(c.name)) p.push(`MALFORMED: checks[${i}].name`); if (!CHECK_RESULTS.includes(c.result)) p.push(`MALFORMED: checks[${i}].result`); if (!Number.isInteger(c.durationMs) || c.durationMs < 0 || c.durationMs > 7 * 86400e3) p.push(`MALFORMED: checks[${i}].durationMs`); });
  if (!isObj(doc.runner)) p.push('MALFORMED: runner'); else { onlyKeys(doc.runner, ['deviceId', 'deviceClass', 'os', 'arch'], 'runner.', p); for (const k of ['deviceId', 'deviceClass', 'os', 'arch']) if (typeof doc.runner[k] !== 'string' || !ID.test(doc.runner[k])) p.push(`MALFORMED: runner.${k}`); }
  if (!isObj(doc.tools) || Object.keys(doc.tools).length === 0) p.push('MALFORMED: tools'); else for (const [k, v] of Object.entries(doc.tools)) { if (!ID.test(k) || typeof v !== 'string' || !VER.test(v)) p.push(`MALFORMED: tools.${k}`); }
  if (!Array.isArray(doc.sources) || doc.sources.length === 0) p.push('MALFORMED: sources must be a non-empty array');
  else doc.sources.forEach((s, i) => { if (!isObj(s)) { p.push(`MALFORMED: sources[${i}]`); return; } onlyKeys(s, ['class', 'sha256'], `sources[${i}].`, p); if (!CLASSES.includes(s.class)) p.push(`MALFORMED: sources[${i}].class`); if (!HEX64.test(s.sha256 ?? '')) p.push(`MALFORMED: sources[${i}].sha256`); });
  for (const k of ['createdAt', 'expiresAt']) if (typeof doc[k] !== 'string' || !ISO.test(doc[k]) || Number.isNaN(Date.parse(doc[k]))) p.push(`MALFORMED: ${k} must be a UTC ISO timestamp`);
  if (!isObj(doc.signature)) p.push('MALFORMED: signature'); else onlyKeys(doc.signature, ['alg', 'keyId', 'sig'], 'signature.', p);
  for (const s of strings(doc)) for (const [re, what] of LEAK) if (re.test(s)) p.push(`NOT_SANITIZED: a value looks like a ${what}`);
  return [...new Set(p)];
}

function sourceIssues(doc) {
  const p = [];
  const byClass = new Map();
  for (const c of doc.classes) { if (byClass.has(c.class)) p.push(`MALFORMED: class ${c.class} listed twice`); byClass.set(c.class, c.result); }
  const seen = new Set();
  for (const c of doc.checks) { if (!byClass.has(c.class)) p.push(`MALFORMED: check ${c.name} belongs to unlisted class ${c.class}`); const k = `${c.class}/${c.name}`; if (seen.has(k)) p.push(`MALFORMED: check ${k} listed twice`); seen.add(k); }
  const srcs = new Set(doc.sources.map((s) => s.class));
  for (const c of byClass.keys()) if (!srcs.has(c)) p.push(`MALFORMED: class ${c} has no source digest`);
  for (const [cls, res] of byClass) { // a class is PASSED only if it has checks and every one passed (internal consistency)
    const cs = doc.checks.filter((c) => c.class === cls); const derived = cs.length > 0 && cs.every((c) => c.result === 'PASS') ? 'PASSED' : 'FAILED';
    if (res !== derived) p.push(`EVIDENCE_INCONSISTENT: class ${cls} says ${res} but its checks say ${derived}`);
  }
  const all = [...byClass.values()].every((r) => r === 'PASSED') ? 'PASSED' : 'FAILED';
  if (doc.result !== all) p.push(`EVIDENCE_INCONSISTENT: result ${doc.result} does not match its classes`);
  return p;
}

/**
 * Fail-closed verification of one sanitized document. ALLOW only when it is well formed, authentically signed by an enrolled and
 * unrevoked device, bound to exactly the expected commit (and tree, profile hash when given), fresh, complete for every required
 * class and check, and every required class PASSED. Anything else is DENY. Pure: pass `now` (ms) and `registry` in.
 * opts: { registry, now, expect:{repo, head, kind?, tree?, base?, profileHash?}, requiredClasses:[...], requiredChecks?:{CLASS:[names]}, maxAgeMs? }
 */
export function verifySanitized(doc, { registry, now, expect, requiredClasses, requiredChecks = {}, maxAgeMs = DEFAULT_TTL_MS } = {}) {
  const deny = (problems) => ({ allow: false, verdict: 'DENY', problems: [...new Set(problems)] });
  if (typeof now !== 'number' || !Number.isFinite(now)) return deny(['NO_CLOCK: the caller must pass now']);
  if (!expect?.repo || !SHA.test(expect?.head ?? '')) return deny(['NO_EXPECTATION: the caller must name the repo and the exact commit']);
  if (!Array.isArray(requiredClasses) || requiredClasses.length === 0 || requiredClasses.some((c) => !CLASSES.includes(c))) return deny(['NO_REQUIRED_CLASSES: nothing to qualify against, denied']);
  const shape = validateShape(doc); if (shape.length) return deny(shape); // an unreadable document is never inspected further
  const p = [...sourceIssues(doc), ...verifyDoc(doc, registry)];
  if (doc.signature.keyId !== doc.runner.deviceId) p.push('EVIDENCE_KEY_MISMATCH: runner identity is not the signing device');
  if (doc.repo !== expect.repo) p.push(`EVIDENCE_WRONG_REPO: ${doc.repo}`);
  if (doc.head !== expect.head) p.push(`EVIDENCE_WRONG_COMMIT: evidence is for ${doc.head.slice(0, 8)}, expected ${expect.head.slice(0, 8)}`);
  if (expect.kind && doc.kind !== expect.kind) p.push(`EVIDENCE_WRONG_KIND: ${doc.kind}`);
  if (expect.tree && doc.tree !== expect.tree) p.push('EVIDENCE_WRONG_TREE: tree hash differs from the commit');
  if (expect.base && doc.base !== expect.base) p.push('EVIDENCE_WRONG_BASE');
  if (expect.profileHash && doc.profile.hash !== expect.profileHash) p.push('EVIDENCE_PROFILE_CHANGED: produced under another profile');
  const created = Date.parse(doc.createdAt), expires = Date.parse(doc.expiresAt);
  if (created > now) p.push('EVIDENCE_FROM_FUTURE');
  if (!(expires > created) || expires - created > MAX_TTL_MS) p.push('EVIDENCE_BAD_EXPIRY: expiry must be after creation and at most 7 days later');
  if (now >= expires) p.push('EVIDENCE_EXPIRED');
  if (now - created > maxAgeMs) p.push('EVIDENCE_STALE: older than the freshness limit');
  const res = new Map(doc.classes.map((c) => [c.class, c.result]));
  for (const cls of requiredClasses) {
    if (!res.has(cls)) { p.push(`EVIDENCE_INCOMPLETE: required class ${cls} is missing`); continue; }
    if (res.get(cls) !== 'PASSED') for (const c of doc.checks.filter((x) => x.class === cls && x.result !== 'PASS')) p.push(`EVIDENCE_FAILED: ${cls} check "${c.name}" is ${c.result}`);
    if (res.get(cls) !== 'PASSED' && !doc.checks.some((x) => x.class === cls)) p.push(`EVIDENCE_FAILED: ${cls} has no checks`);
    for (const name of requiredChecks[cls] ?? []) { const c = doc.checks.find((x) => x.class === cls && x.name === name); if (!c) p.push(`EVIDENCE_INCOMPLETE: required check "${name}" of ${cls} is missing`); else if (c.result !== 'PASS') p.push(`EVIDENCE_FAILED: ${cls} check "${name}" is ${c.result}`); }
  }
  return p.length ? deny(p) : { allow: true, verdict: 'ALLOW', problems: [] };
}

const toolVersion = (v) => String((v && typeof v === 'object' ? v.version : v) ?? 'unknown').replace(/[^A-Za-z0-9 ._+()-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'unknown';
/**
 * Build the sanitized document from the full signed records of ONE exact commit (all classes). Every record is verified first
 * (authentic, same repo, commit, tree, profile version, kind): a mix or a forged record throws. Deterministic: createdAt is the
 * latest record finish time, never the wall clock, so exporting the same records twice gives byte-identical output.
 */
export function buildSanitized({ records, profileId, h, ttlMs = DEFAULT_TTL_MS, registry = readRegistry(h) }) {
  if (!Array.isArray(records) || records.length === 0) throw new Error('no evidence records to export');
  if (ttlMs <= 0 || ttlMs > MAX_TTL_MS) throw new Error('ttl must be between 0 and 7 days');
  const r0 = records[0];
  for (const r of records) {
    const bad = verifySignature(r, registry); if (bad.length) throw new Error(`record for ${r.class} is not authentic: ${bad[0]}`);
    for (const k of ['repo', 'head', 'base', 'mergeTree', 'configVersion', 'kind']) if (r[k] !== r0[k]) throw new Error(`records disagree on ${k}: refusing to mix`);
  }
  const dev = activeDevice(h); if (!dev) throw new Error('no enrolled device to sign with');
  const sorted = [...records].sort((a, b) => CLASSES.indexOf(a.class) - CLASSES.indexOf(b.class));
  const created = new Date(Math.max(...records.map((r) => Date.parse(r.finishedAt))));
  const tools = {}; for (const [k, v] of Object.entries(r0.toolchain ?? {})) if (ID.test(k)) tools[k] = toolVersion(v);
  const classes = sorted.map((r) => ({ class: r.class, result: r.result === 'PASSED' && r.treeClean === true && r.steps.length > 0 && r.steps.every((s) => s.status === 'PASS') ? 'PASSED' : 'FAILED' }));
  const doc = {
    schema: SCHEMA_ID, kciVersion: KCI_VERSION, repo: r0.repo, kind: r0.kind, head: r0.head, ...(r0.kind === 'pr' ? { base: r0.base } : {}), tree: r0.mergeTree,
    profile: { id: profileId, hash: r0.configVersion }, result: classes.every((c) => c.result === 'PASSED') ? 'PASSED' : 'FAILED', classes,
    checks: sorted.flatMap((r) => r.steps.map((s) => ({ class: r.class, name: s.name, result: CHECK_RESULTS.includes(s.status) ? s.status : 'ERROR', durationMs: Math.max(0, Math.round(s.ms ?? 0)) }))),
    runner: { deviceId: dev.id, deviceClass: r0.worker.deviceClass, os: r0.worker.os, arch: r0.worker.arch }, tools,
    sources: sorted.map((r) => ({ class: r.class, sha256: sha256(Buffer.from(canonical(r))) })),
    createdAt: created.toISOString(), expiresAt: new Date(created.getTime() + ttlMs).toISOString(),
  };
  const shape = validateShape({ ...doc, signature: { alg: 'ed25519', keyId: dev.id, sig: '' } }); if (shape.length) throw new Error(`export would not be sanitized: ${shape[0]}`);
  return signDoc(doc, dev.id, h);
}

// ---- the public-safe store: <KCI_HOME>/public-evidence/<owner__repo>/<head>.json (outside every repository, device-local)
export const publicEvidencePath = (repo, head, h = home()) => path.join(h, 'public-evidence', repo.replace('/', '__'), `${head}.json`);
/** Export every class that has a signed record for this exact commit into one sanitized document and store it. */
export function exportPublic({ repo, head, profileId, h = home(), ttlMs, classes = CLASSES }) {
  const records = classes.map((c) => readEvidence(repo, head, c, h)).filter(Boolean);
  const doc = buildSanitized({ records, profileId, h, ttlMs });
  const f = publicEvidencePath(repo, head, h);
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  fs.writeFileSync(f, JSON.stringify(doc, null, 2) + '\n', { mode: 0o600 });
  return { file: f, doc };
}
/** Read the stored document for a commit. { storePresent, raw } : raw is null when nothing is stored for that commit. */
export function readPublic(repo, head, h = home()) {
  const storePresent = fs.existsSync(path.join(h, 'public-evidence')) || fs.existsSync(path.join(h, 'devices.json'));
  let raw = null; try { raw = fs.readFileSync(publicEvidencePath(repo, head, h), 'utf8'); } catch { /* none stored */ }
  return { storePresent, raw };
}
/** Parse and verify a stored document. Unparseable text is MALFORMED (deny), never an exception. */
export function verifyRaw(raw, opts) {
  let doc; try { doc = JSON.parse(raw); } catch { return { allow: false, verdict: 'DENY', problems: ['MALFORMED: not valid JSON'] }; }
  return verifySanitized(doc, opts);
}
