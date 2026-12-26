#!/usr/bin/env node
// V22.3 workstream E+8 (W893): shared-component release isolation check for a CONSUMER repository.
// Offline and deterministic: reads package.json files, package-lock.json, vendored tarball bytes, source imports and (optionally)
// the pin record from a base git ref. No network, no registry call, no `gh`. Design: _docs/ci-cd/V223_WS_E_SHARED_COMPONENT_RELEASE_ISOLATION_2026-12-27.md
//
// Exit: 0 no error findings, 1 error findings, 2 usage error. Warnings never fail unless --strict-warn.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCOPE = '@kiorly/';
export const DEFAULT_RECORD = '_docs/ci-cd/V223_WS_E_PIN_RECORD.json';
const DEP_SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const SRC_EXT = /\.(?:[cm]?[jt]sx?)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.next', 'coverage', 'vendor', '.git', 'generated']);

/* ------------------------------ semver (small, offline, no dependency) ------------------------------ */
const SV = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
export function parseVersion(s) {
  const m = SV.exec(String(s));
  return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [] } : null;
}
function cmpPre(a, b) {
  if (!a.length && !b.length) return 0;
  if (!a.length) return 1;
  if (!b.length) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const an = /^\d+$/.test(a[i]), bn = /^\d+$/.test(b[i]);
    if (an && bn) { const d = +a[i] - +b[i]; if (d) return d < 0 ? -1 : 1; }
    else if (an) return -1;
    else if (bn) return 1;
    else if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}
export function cmpVersion(a, b) {
  for (const k of ['major', 'minor', 'patch']) if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  return cmpPre(a.pre, b.pre);
}
const v3 = (major, minor, patch, pre = []) => ({ major, minor, patch, pre });
// One comparator token -> list of [op, version] pairs, or null when unparseable.
function comparators(tok) {
  if (tok === '' || tok === '*' || tok === 'x' || tok === 'X') return [];
  let m = /^(\^|~|>=|<=|>|<|=)?\s*v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?$/.exec(tok);
  if (!m) return null;
  const op = m[1] || '';
  const isX = (x) => x === undefined || /^[xX*]$/.test(x);
  if (isX(m[2])) return [];
  const maj = +m[2], hasMin = !isX(m[3]), hasPat = hasMin && !isX(m[4]);
  const min = hasMin ? +m[3] : 0, pat = hasPat ? +m[4] : 0, pre = m[5] ? m[5].split('.') : [];
  const lo = v3(maj, min, pat, pre);
  if (op === '^') {
    const hi = maj > 0 ? v3(maj + 1, 0, 0) : (!hasMin ? v3(1, 0, 0) : min > 0 || !hasPat ? v3(0, min + 1, 0) : v3(0, 0, pat + 1));
    return [['>=', lo], ['<', hi]];
  }
  if (op === '~') return [['>=', lo], ['<', hasMin ? v3(maj, min + 1, 0) : v3(maj + 1, 0, 0)]];
  if (op === '' || op === '=') {
    if (hasPat) return [['>=', lo], ['<=', lo]];
    return [['>=', lo], ['<', hasMin ? v3(maj, min + 1, 0) : v3(maj + 1, 0, 0)]];
  }
  const exact = hasPat;
  if (op === '>') return exact ? [['>', lo]] : [['>=', hasMin ? v3(maj, min + 1, 0) : v3(maj + 1, 0, 0)]];
  if (op === '>=') return [['>=', lo]];
  if (op === '<') return [['<', lo]];
  return exact ? [['<=', lo]] : [['<', hasMin ? v3(maj, min + 1, 0) : v3(maj + 1, 0, 0)]];
}
// true | false | null (range text not understood: callers must treat null as a finding, never as a pass)
export function satisfies(version, range) {
  const v = parseVersion(version);
  if (!v) return null;
  const r = String(range ?? '').trim();
  if (/^(latest|next|beta|canary)$/i.test(r) || /^(?:file|git|github|https?|link|workspace|npm):/.test(r)) return null;
  let anySet = false;
  for (const set of r.split('||')) {
    const toks = set.trim().split(/\s+/).filter(Boolean);
    const joined = [];
    for (let i = 0; i < toks.length; i++) { // glue ">= 1.0.0" written with a space
      if (/^(\^|~|>=|<=|>|<|=)$/.test(toks[i]) && toks[i + 1]) { joined.push(toks[i] + toks[i + 1]); i++; } else joined.push(toks[i]);
    }
    if (joined.length === 0) joined.push('');
    let ok = true, understood = true, preOk = v.pre.length === 0, any = false;
    for (const t of joined) {
      const cs = comparators(t);
      if (cs === null) { understood = false; break; }
      for (const [op, lim] of cs) {
        any = true;
        const c = cmpVersion(v, lim);
        const pass = op === '>=' ? c >= 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c < 0;
        if (!pass) ok = false;
        if (lim.pre.length && lim.major === v.major && lim.minor === v.minor && lim.patch === v.patch) preOk = true;
      }
    }
    if (!understood) return null;
    if (!any) preOk = preOk || v.pre.length === 0; // "*" never admits a prerelease
    if (ok && preOk) return true;
    anySet = true;
  }
  return anySet ? false : null;
}
export const isUnbounded = (range) => {
  const r = String(range ?? '').trim();
  return r === '' || r === '*' || /^[xX]$/.test(r) || /^>=\s*0(\.0)?(\.0)?$/.test(r) || /^latest$/i.test(r);
};

/* ------------------------------ pin specs ------------------------------ */
const TGZ_VER = /-(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)\.tgz$/;
// Returns { kind, version?, file?, sha? } for an acceptable pin, or { kind: 'floating'|'unversioned-file'|..., reason }.
export function parseSpec(spec) {
  const s = String(spec ?? '').trim();
  if (SV.test(s) && !/\+/.test(s)) return { kind: 'exact', version: s };
  if (s.startsWith('file:')) {
    const file = s.slice(5);
    const m = TGZ_VER.exec(file);
    if (m && parseVersion(m[1])) return { kind: 'tarball', version: m[1], file };
    return { kind: 'unversioned-file', reason: 'file: spec without an exact version in the tarball file name' };
  }
  const g = /^git\+.+#([0-9a-f]{40})$/.exec(s);
  if (g) return { kind: 'git-sha', sha: g[1] };
  if (/^(?:git|github):|^git\+|^https?:/.test(s)) return { kind: 'floating', reason: 'git or url source without a full 40-hex commit' };
  return { kind: 'floating', reason: s === '' ? 'empty spec' : `range or tag "${s}" can resolve to a different release later` };
}

/* ------------------------------ readers ------------------------------ */
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const posix = (p) => p.split(sep).join('/');
const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const sri512 = (p) => 'sha512-' + createHash('sha512').update(readFileSync(p)).digest('base64');

export function workspaceDirs(root, rootPkg) {
  const ws = Array.isArray(rootPkg.workspaces) ? rootPkg.workspaces : rootPkg.workspaces?.packages ?? [];
  const out = [];
  for (const w of ws) {
    if (w.endsWith('/*')) {
      const base = join(root, w.slice(0, -2));
      if (existsSync(base)) for (const d of readdirSync(base).sort()) if (existsSync(join(base, d, 'package.json'))) out.push(posix(join(w.slice(0, -2), d)));
    } else if (existsSync(join(root, w, 'package.json'))) out.push(posix(normalize(w)));
  }
  return out;
}

export function collectManifests(root) {
  const rootPkg = readJson(join(root, 'package.json'));
  const dirs = ['.', ...workspaceDirs(root, rootPkg)];
  return dirs.map((dir) => {
    const pkg = dir === '.' ? rootPkg : readJson(join(root, dir, 'package.json'));
    return { dir, pkg, file: posix(join(dir, 'package.json')) };
  });
}

export function collectDeclared(manifests) {
  const out = [];
  for (const m of manifests) for (const sec of DEP_SECTIONS) for (const [name, spec] of Object.entries(m.pkg[sec] ?? {}))
    if (name.startsWith(SCOPE)) out.push({ name, spec, section: sec, dir: m.dir, file: m.file });
  return out;
}

// Static `import ... from 'x'` / `export ... from 'x'` / `import 'x'` must START a line (so a fixture string that merely contains an import is not a hit);
// dynamic import('x') and require('x') count anywhere.
const NAME = String.raw`(@kiorly\/[a-z0-9][a-z0-9._-]*)(?:\/[^'"]*)?`;
const IMPORT_RES = [
  new RegExp(String.raw`^[ \t]*(?:import|export|\})[^'"\n]*?\bfrom[ \t]*(['"])${NAME}\1`, 'gm'),
  new RegExp(String.raw`^[ \t]*import[ \t]*(['"])${NAME}\1`, 'gm'),
  new RegExp(String.raw`\b(?:import|require)\s*\(\s*(['"])${NAME}\1`, 'g'),
];
// Blanks `//` and `/* */` comments (newlines kept) so commented-out imports are not hits. String and template literals are respected; ' and " reset at a newline
// so a regex literal holding a quote cannot desynchronise more than one line. Strings that merely CONTAIN import text remain a known false positive.
export function stripComments(text) {
  let out = '', i = 0, q = null;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (q) {
      out += c;
      if (c === '\\') { out += n ?? ''; i += 2; continue; }
      if (c === q || (c === '\n' && q !== '`')) q = null;
      i++; continue;
    }
    if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') { const e = text.indexOf('*/', i + 2); const end = e < 0 ? text.length : e + 2; out += text.slice(i, end).replace(/[^\n]/g, ' '); i = end; continue; }
    if (c === '"' || c === "'" || c === '`') q = c;
    out += c; i++;
  }
  return out;
}
export function collectImports(root, manifests) {
  const found = []; // { name, dir, file }
  const walk = (abs, wsDir, skipNested) => {
    for (const e of readdirSync(abs, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        const next = join(abs, e.name);
        if (skipNested && skipNested.has(posix(relative(root, next)))) continue;
        walk(next, wsDir, skipNested);
      } else if (SRC_EXT.test(e.name)) {
        const text = stripComments(readFileSync(join(abs, e.name), 'utf8'));
        for (const re of IMPORT_RES) for (const m of text.matchAll(re)) found.push({ name: m[2], dir: wsDir, file: posix(relative(root, join(abs, e.name))) });
      }
    }
  };
  const wsDirs = new Set(manifests.filter((m) => m.dir !== '.').map((m) => m.dir));
  for (const m of manifests) {
    const abs = join(root, m.dir);
    if (existsSync(abs)) walk(abs, m.dir, m.dir === '.' ? wsDirs : null);
  }
  return found;
}

/* ------------------------------ the checks ------------------------------ */
const F = (code, severity, message, where) => ({ code, severity, message, ...(where ? { where } : {}) });

export function bumpClass(from, to) {
  const a = parseVersion(from), b = parseVersion(to);
  if (!a || !b) return 'unknown';
  if (a.major !== b.major) return 'major';
  if (a.major === 0 && a.minor !== b.minor) return 'breaking-0x';
  return cmpVersion(a, b) === 0 ? 'same' : 'compatible';
}

function noteProblem(root, rec) {
  if (!rec?.note || typeof rec.note !== 'string') return 'no "note" path';
  if (isAbsolute(rec.note) || normalize(rec.note).split(sep).includes('..')) return 'note path escapes the repository';
  const p = join(root, rec.note);
  if (!existsSync(p) || !statSync(p).isFile()) return `note file ${rec.note} does not exist`;
  const text = readFileSync(p, 'utf8');
  if (text.trim().length < 40) return `note file ${rec.note} is empty or trivial`;
  if (!text.includes(rec.from) || !text.includes(rec.to)) return `note file ${rec.note} must name both ${rec.from} and ${rec.to}`;
  if (!/rollback/i.test(text)) return `note file ${rec.note} must describe the rollback`;
  return null;
}

export function resolvePins(declared, manifests) {
  // Returns { pins: {name: {version, spec, kind, file?, source}}, findings }
  const findings = [], pins = {}, wsByName = new Map(manifests.filter((m) => m.dir !== '.').map((m) => [m.pkg.name, m]));
  for (const d of declared) {
    const where = `${d.file}#${d.section}.${d.name}`;
    let p = parseSpec(d.spec);
    const ws = wsByName.get(d.name);
    if (ws) { // a workspace package must be pinned to the workspace's own exact version
      if (p.kind === 'exact' && p.version === ws.pkg.version) p = { kind: 'workspace', version: p.version, dir: ws.dir };
      else { findings.push(F('workspace-pin-mismatch', 'error', `${d.name} is a workspace package at ${ws.pkg.version}; spec "${d.spec}" does not pin that exact version`, where)); continue; }
    }
    if (p.kind === 'floating' || p.kind === 'unversioned-file') {
      findings.push(F(p.kind === 'floating' ? 'floating-pin' : 'unversioned-file-pin', 'error', `${d.name}: "${d.spec}" - ${p.reason}`, where));
      continue;
    }
    if (p.kind === 'git-sha') { findings.push(F('unsupported-pin-source', 'error', `${d.name}: git sha pins have no verifiable artifact hash in this prototype; use a vendored tarball`, where)); continue; }
    const key = d.name, prev = pins[key];
    const cur = { version: p.version, kind: p.kind, spec: d.spec, file: p.file ? posix(normalize(join(d.dir, p.file))) : undefined, dir: p.dir };
    if (prev && (prev.version !== cur.version || prev.file !== cur.file))
      findings.push(F('pin-conflict', 'error', `${d.name} is pinned to ${prev.version} and ${cur.version} in different manifests; one release per consumer`, where));
    else pins[key] = prev ?? cur;
  }
  return { pins, findings };
}

export function checkArtifacts(root, pins) {
  const findings = [];
  for (const [name, p] of Object.entries(pins)) {
    if (p.kind !== 'tarball') continue;
    const abs = join(root, p.file);
    if (!existsSync(abs)) { findings.push(F('missing-artifact', 'error', `${name}@${p.version}: tarball ${p.file} is not in the repository`, p.file)); continue; }
    p.sha256 = sha256(abs);
    p.integrity = sri512(abs);
    const side = abs + '.sha256';
    if (existsSync(side)) {
      const want = readFileSync(side, 'utf8').trim().split(/\s+/)[0];
      if (want !== p.sha256) findings.push(F('sidecar-mismatch', 'error', `${name}@${p.version}: ${p.file}.sha256 says ${want} but the tarball hashes to ${p.sha256}`, p.file));
    }
  }
  return findings;
}

export function checkLockfile(root, lock, manifests, pins) {
  const findings = [], pk = lock?.packages;
  if (!pk) return [F('lockfile-unreadable', 'error', 'package-lock.json has no "packages" map (lockfileVersion >= 2 required)')];
  // 1. each manifest's declared @kiorly specs must be byte-identical in the lock's own record of that manifest
  for (const m of manifests) {
    const entry = pk[m.dir === '.' ? '' : m.dir];
    if (!entry) { findings.push(F('lock-drift', 'error', `lockfile has no entry for workspace ${m.dir}`, m.file)); continue; }
    for (const sec of DEP_SECTIONS) {
      const a = Object.fromEntries(Object.entries(m.pkg[sec] ?? {}).filter(([n]) => n.startsWith(SCOPE)));
      const b = Object.fromEntries(Object.entries(entry[sec] ?? {}).filter(([n]) => n.startsWith(SCOPE)));
      for (const n of new Set([...Object.keys(a), ...Object.keys(b)]))
        if (a[n] !== b[n]) findings.push(F('lock-drift', 'error', `${m.file} ${sec}.${n} is ${JSON.stringify(a[n])} but the lockfile recorded ${JSON.stringify(b[n])}; run npm install and commit the lockfile`, m.file));
    }
  }
  // 2. resolved entries must match the pin: version, source file, integrity
  for (const [name, p] of Object.entries(pins)) {
    const e = pk[`node_modules/${name}`];
    if (!e) { findings.push(F('lock-drift', 'error', `${name} is pinned but node_modules/${name} is absent from the lockfile`, 'package-lock.json')); continue; }
    if (p.kind === 'workspace') {
      if (!(e.link === true && e.resolved === p.dir)) findings.push(F('lock-drift', 'error', `${name}: lockfile does not link the workspace at ${p.dir}`, 'package-lock.json'));
      continue;
    }
    if (e.version !== p.version) findings.push(F('lock-drift', 'error', `${name}: pinned ${p.version} but lockfile resolved ${e.version}`, 'package-lock.json'));
    if (p.kind === 'tarball') {
      if (e.resolved !== `file:${p.file}`) findings.push(F('lock-drift', 'error', `${name}: lockfile resolved ${e.resolved}, expected file:${p.file}`, 'package-lock.json'));
      if (p.integrity && e.integrity !== p.integrity) findings.push(F('integrity-mismatch', 'error', `${name}@${p.version}: lockfile integrity does not match the tarball bytes (re-published or edited artifact?)`, p.file));
    } else if (!e.integrity) findings.push(F('lock-drift', 'error', `${name}: registry pin has no integrity in the lockfile`, 'package-lock.json'));
  }
  // 3. nested copies and orphans
  const referenced = new Set(Object.keys(pins));
  for (const [path, e] of Object.entries(pk)) for (const sec of DEP_SECTIONS) for (const n of Object.keys(e[sec] ?? {})) if (n.startsWith(SCOPE)) referenced.add(n);
  for (const [path, e] of Object.entries(pk)) {
    const m = /(?:^|\/)node_modules\/(@kiorly\/[^/]+)$/.exec(path);
    if (!m) continue;
    if (path !== `node_modules/${m[1]}`) { if (e.version && pins[m[1]] && e.version !== pins[m[1]].version) findings.push(F('nested-copy', 'error', `${path} is ${e.version} while the consumer pins ${pins[m[1]].version}: two releases loaded at once`, path)); }
    else if (!referenced.has(m[1])) findings.push(F('orphan-lock-entry', 'warn', `${m[1]} is in the lockfile but no manifest declares it`, path));
  }
  return findings;
}

export function checkPinGraph(lock, pins) {
  // cross-component constraints declared inside released packages (as recorded in the lockfile) vs the versions this consumer pinned
  const findings = [], pk = lock?.packages ?? {};
  for (const [name] of Object.entries(pins)) {
    const e = pk[`node_modules/${name}`] ?? {};
    for (const sec of ['dependencies', 'peerDependencies', 'optionalDependencies']) for (const [dep, range] of Object.entries(e[sec] ?? {})) {
      if (!dep.startsWith(SCOPE)) continue;
      const have = pins[dep];
      const where = `${name} ${sec}.${dep}`;
      if (!have) { if (sec !== 'optionalDependencies') findings.push(F('graph-missing-peer', 'error', `${name}@${pins[name].version} requires ${dep} ${range} but the consumer pins no ${dep}`, where)); continue; }
      const ok = satisfies(have.version, range);
      if (ok === null) findings.push(F('graph-range-unparseable', 'warn', `${where} range "${range}" not understood; cannot prove ${dep}@${have.version} satisfies it`, where));
      else if (!ok) findings.push(F('graph-incompatible', 'error', `${name}@${pins[name].version} needs ${dep} ${range}; consumer pins ${have.version}`, where));
      else if (isUnbounded(range)) findings.push(F('graph-unbounded-range', 'warn', `${where} is "${range}": the producer accepts any ${dep}, so a major bump of ${dep} is not proven compatible with ${name}`, where));
    }
  }
  return findings;
}

export function checkImports(imports, declared, manifests) {
  const findings = [], selfNames = new Set(manifests.map((m) => m.pkg.name));
  const seen = new Set();
  for (const i of imports) {
    if (selfNames.has(i.name) && manifests.find((m) => m.pkg.name === i.name)?.dir === i.dir) continue;
    const ok = declared.some((d) => d.name === i.name && (d.dir === i.dir || d.dir === '.'));
    const key = `${i.dir}|${i.name}`;
    if (!ok && !seen.has(key)) { seen.add(key); findings.push(F('missing-pin', 'error', `${i.name} is imported in ${i.dir} (${i.file}) but not declared in its manifest or the root manifest; it only resolves through hoisting`, i.file)); }
  }
  return findings;
}

export function checkStaleVendor(root, pins, vendorDir = 'vendor') {
  const abs = join(root, vendorDir);
  if (!existsSync(abs)) return [];
  const used = new Set(Object.values(pins).filter((p) => p.file).map((p) => basename(p.file)));
  return readdirSync(abs).filter((f) => f.endsWith('.tgz') && !used.has(f)).sort()
    .map((f) => F('stale-vendor-artifact', 'warn', `${vendorDir}/${f} is not pinned by any manifest (unused release artifact; remove or document)`, `${vendorDir}/${f}`));
}
const basename = (p) => p.split('/').pop();

// An undeclared import may be waived only per (package, file) with a written reason, inside the record. Waivers are visible in the diff:
// an added waiver is a warning naming the file so a human reviewer must look (cooperative: nothing here can stop the author adding one).
export function applyAllowances(importFindings, record, baseRecord) {
  const allow = record?.allowances ?? [], out = [], used = new Set();
  for (const f of importFindings) {
    const m = /^(@kiorly\/[^ ]+) is imported/.exec(f.message);
    const i = allow.findIndex((a) => a.package === m?.[1] && a.file === f.where && typeof a.reason === 'string' && a.reason.trim().length >= 20);
    if (i >= 0) used.add(i); else out.push(f);
  }
  allow.forEach((a, i) => {
    if (typeof a.reason !== 'string' || a.reason.trim().length < 20) out.push(F('allowance-no-reason', 'error', `allowance for ${a.package} in ${a.file} needs a reason of at least 20 characters`, a.file));
    else if (!used.has(i)) out.push(F('allowance-unused', 'warn', `allowance for ${a.package} in ${a.file} matches no undeclared import; remove it`, a.file));
    else if (baseRecord && !(baseRecord.allowances ?? []).some((b) => b.package === a.package && b.file === a.file))
      out.push(F('allowance-added', 'warn', `new waiver for ${a.package} in ${a.file}: ${a.reason} (reviewer must confirm)`, a.file));
  });
  return out;
}

export function buildRecord(pins, prior) {
  const out = { schema: 1, scope: SCOPE, pins: {}, migrations: prior?.migrations ?? [], allowances: prior?.allowances ?? [] };
  for (const name of Object.keys(pins).sort()) {
    const p = pins[name];
    out.pins[name] = { version: p.version, source: p.kind === 'tarball' ? 'vendor-tarball' : p.kind === 'workspace' ? 'workspace' : 'registry', ...(p.file ? { file: p.file, sha256: p.sha256 } : {}) };
  }
  return out;
}

export function checkRecord(root, pins, record, baseRecord) {
  const findings = [];
  if (!record) return [F('missing-record', 'error', `pin record is absent; generate it with --write-record and commit it`)];
  const rp = record.pins ?? {};
  const want = buildRecord(pins).pins;
  for (const n of new Set([...Object.keys(rp), ...Object.keys(want)])) {
    if (!want[n]) findings.push(F('record-drift', 'error', `record lists ${n} but no manifest pins it`, n));
    else if (!rp[n]) findings.push(F('record-drift', 'error', `${n}@${want[n].version} is pinned but not in the record`, n));
    else if (JSON.stringify(rp[n]) !== JSON.stringify(want[n])) findings.push(F('record-drift', 'error', `record for ${n} is ${JSON.stringify(rp[n])} but the repository pins ${JSON.stringify(want[n])}`, n));
  }
  // compare with the base (trusted) record: immutability and major bumps
  const bp = baseRecord?.pins;
  if (bp) for (const [n, cur] of Object.entries(want)) {
    const was = bp[n];
    if (!was) continue;
    if (was.version === cur.version && was.sha256 && cur.sha256 && was.sha256 !== cur.sha256)
      findings.push(F('republished-version', 'error', `${n}@${cur.version}: tarball bytes changed without a version change (base ${was.sha256.slice(0, 12)}, now ${cur.sha256.slice(0, 12)}); releases are immutable`, n));
    const cls = bumpClass(was.version, cur.version);
    if (cls === 'major' || cls === 'breaking-0x') {
      const rec = (record.migrations ?? []).find((m) => m.package === n && m.from === was.version && m.to === cur.version);
      if (!rec) findings.push(F('major-bump-no-migration-note', 'error', `${n} moves ${was.version} -> ${cur.version} (${cls}) with no migrations[] entry {package, from, to, note}`, n));
      else { const why = noteProblem(root, rec); if (why) findings.push(F('major-bump-bad-migration-note', 'error', `${n} ${was.version} -> ${cur.version}: ${why}`, n)); }
    }
  }
  return findings;
}

/* ------------------------------ release impact (producer side, from consumer records) ------------------------------ */
export function releaseImpact({ pkg, version, records, expectedConsumers = [] }) {
  const rel = parseVersion(version);
  const rows = [], findings = [];
  if (!rel) throw new Error(`release version ${version} is not exact semver`);
  const byName = new Map(records.map((r) => [r.consumer, r]));
  for (const c of expectedConsumers) if (!byName.has(c)) { rows.push({ consumer: c, status: 'UNKNOWN', detail: 'no pin record supplied' }); findings.push(F('consumer-record-missing', 'error', `no pin record for consumer ${c}; isolation for this release cannot be asserted`, c)); }
  for (const r of records) {
    const p = r.record?.pins?.[pkg];
    if (!p) { rows.push({ consumer: r.consumer, status: 'NOT_A_CONSUMER', detail: `does not pin ${pkg}` }); continue; }
    const cls = bumpClass(p.version, version);
    if (cls === 'same') rows.push({ consumer: r.consumer, status: 'ALREADY_ON_RELEASE', pinned: p.version });
    else rows.push({ consumer: r.consumer, status: 'UNAFFECTED_UNTIL_PIN_CHANGES', pinned: p.version, adoption: cls, needsMigrationNote: cls === 'major' || cls === 'breaking-0x' });
  }
  return { pkg, version, rows: rows.sort((a, b) => a.consumer.localeCompare(b.consumer)), findings };
}

/* ------------------------------ orchestration ------------------------------ */
export function runChecks(root, { recordPath = DEFAULT_RECORD, baseRecord = null, strictVendor = true } = {}) {
  const findings = [];
  const manifests = collectManifests(root);
  const declared = collectDeclared(manifests);
  const { pins, findings: pf } = resolvePins(declared, manifests);
  findings.push(...pf);
  findings.push(...checkArtifacts(root, pins));
  const lockPath = join(root, 'package-lock.json');
  const lock = existsSync(lockPath) ? readJson(lockPath) : null;
  if (!lock) findings.push(F('lockfile-missing', 'error', 'package-lock.json is absent; pins are not reproducible', 'package-lock.json'));
  else { findings.push(...checkLockfile(root, lock, manifests, pins)); findings.push(...checkPinGraph(lock, pins)); }
  const recAbs = join(root, recordPath);
  const record = existsSync(recAbs) ? readJson(recAbs) : null;
  findings.push(...applyAllowances(checkImports(collectImports(root, manifests), declared, manifests), record, baseRecord));
  if (strictVendor) findings.push(...checkStaleVendor(root, pins));
  findings.push(...checkRecord(root, pins, record, baseRecord));
  return { pins, record, findings, errors: findings.filter((f) => f.severity === 'error').length, warnings: findings.filter((f) => f.severity === 'warn').length };
}

/* ------------------------------ CLI ------------------------------ */
function parseArgs(argv) {
  const o = { root: process.cwd(), recordPath: DEFAULT_RECORD, json: false, strictWarn: false, writeRecord: false, consumers: [] };
  const need = (i) => { if (i + 1 >= argv.length) throw new Error(`${argv[i]} needs a value`); return argv[i + 1]; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') o.root = resolve(need(i++)); else if (a === '--record') o.recordPath = need(i++);
    else if (a === '--base-ref') o.baseRef = need(i++); else if (a === '--base-record') o.baseRecordFile = resolve(need(i++));
    else if (a === '--write-record') o.writeRecord = true; else if (a === '--json') o.json = true; else if (a === '--strict-warn') o.strictWarn = true;
    else if (a === '--impact') o.impact = need(i++); else if (a === '--records-dir') o.recordsDir = resolve(need(i++));
    else if (a === '--consumers') o.consumers = need(i++).split(',').map((s) => s.trim()).filter(Boolean);
    else throw new Error(`unknown option ${a}`);
  }
  if (o.baseRef && o.baseRecordFile) throw new Error('--base-ref and --base-record are exclusive');
  if (o.baseRef && (o.baseRef.startsWith('-') || !/^[0-9A-Za-z._\/-]+$/.test(o.baseRef))) throw new Error('--base-ref must not start with "-" and may only contain letters, digits, . _ / -');
  return o;
}

// Returns { record, source }. An unresolvable ref THROWS (exit 2): a typo or a shallow checkout must never silently skip the base comparisons.
// A resolvable ref with no record file at that path is a genuine first adoption (record null), logged by the caller.
function loadBase(o) {
  if (o.baseRecordFile) return existsSync(o.baseRecordFile) ? { record: readJson(o.baseRecordFile), source: o.baseRecordFile } : { record: null, source: 'none (first adoption)' };
  if (!o.baseRef) return { record: null, source: null };
  const v = spawnSync('git', ['-C', o.root, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${o.baseRef}^{commit}`], { encoding: 'utf8' });
  const sha = v.status === 0 ? v.stdout.trim() : '';
  if (!sha) throw new Error(`--base-ref ${o.baseRef} does not resolve to a commit (typo, or a shallow checkout without that ref: fetch it first); refusing to skip the base comparisons`);
  const r = spawnSync('git', ['-C', o.root, 'cat-file', '-e', `${sha}:${o.recordPath}`]);
  if (r.status !== 0) return { record: null, source: `none (first adoption; ${o.recordPath} is absent at ${sha.slice(0, 12)})` };
  const s = spawnSync('git', ['-C', o.root, 'show', `${sha}:${o.recordPath}`], { encoding: 'utf8' });
  if (s.status !== 0) throw new Error(`git show failed: ${s.stderr.trim()}`);
  return { record: JSON.parse(s.stdout), source: sha };
}

export function main(argv) {
  let o;
  try { o = parseArgs(argv); } catch (e) { process.stderr.write(`usage error: ${e.message}\n`); return 2; }
  try {
    if (o.impact) {
      const m = /^(@[^@/]+\/[^@/]+)@(.+)$/.exec(o.impact);
      if (!m || !o.recordsDir) throw new Error('--impact needs <@scope/name>@<version> and --records-dir');
      const records = readdirSync(o.recordsDir).filter((f) => f.endsWith('.json')).sort().map((f) => ({ consumer: f.replace(/\.json$/, ''), record: readJson(join(o.recordsDir, f)) }));
      const res = releaseImpact({ pkg: m[1], version: m[2], records, expectedConsumers: o.consumers });
      process.stdout.write(o.json ? JSON.stringify(res, null, 2) + '\n' : res.rows.map((r) => `${r.status.padEnd(30)} ${r.consumer} ${r.pinned ?? ''} ${r.needsMigrationNote ? '(adoption needs a migration note)' : ''}${r.detail ?? ''}`).join('\n') + '\n');
      return res.findings.length ? 1 : 0;
    }
    if (o.writeRecord) {
      const pre = runChecks(o.root, { recordPath: o.recordPath });
      const blocking = pre.findings.filter((f) => f.severity === 'error' && !['missing-record', 'record-drift', 'missing-pin'].includes(f.code));
      if (blocking.length) { process.stderr.write('refusing to write a record while pins are broken:\n' + blocking.map((f) => `  ${f.code}: ${f.message}`).join('\n') + '\n'); return 1; }
      mkdirSync(dirname(join(o.root, o.recordPath)), { recursive: true });
      writeFileSync(join(o.root, o.recordPath), JSON.stringify(buildRecord(pre.pins, pre.record), null, 2) + '\n');
      process.stdout.write(`wrote ${o.recordPath}\n`);
      return 0;
    }
    const base = loadBase(o);
    const res = runChecks(o.root, { recordPath: o.recordPath, baseRecord: base.record });
    if (o.json) process.stdout.write(JSON.stringify({ pins: res.pins, findings: res.findings, errors: res.errors, warnings: res.warnings }, null, 2) + '\n');
    else {
      if (base.source) process.stdout.write(`base record: ${base.source}\n`);
      for (const f of res.findings) process.stdout.write(`${f.severity.toUpperCase().padEnd(5)} ${f.code}: ${f.message}\n`);
      process.stdout.write(`shared-pin-check: ${Object.keys(res.pins).length} pins, ${res.errors} errors, ${res.warnings} warnings\n`);
    }
    return res.errors || (o.strictWarn && res.warnings) ? 1 : 0;
  } catch (e) { process.stderr.write(`shared-pin-check internal error: ${e.message}\n`); return 2; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
