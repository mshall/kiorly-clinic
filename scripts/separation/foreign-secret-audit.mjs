#!/usr/bin/env node
// AH-C2 A2 (criterion 2 "Credentials isolated", metric foreign_secrets): static, offline, NAMES-ONLY audit of the secret and credential
// references of every service in scope. For each service it reports which secret/credential variable names belong to a DIFFERENT owner
// than the service's own. Label: FIXTURE_TESTED. It registers no evidence and never claims criterion 2 MET (`criterionClaim: 'NONE'`).
//
// Sources (read only, no network, no child process, node: builtins only):
//   - docker compose files (a base file plus optional overrides form one "compose set"); service environment, env_file and secrets entries;
//   - env templates (`*.example`, `*.template`, `*.sample`, `*.tmpl`, `*.dist`): variable NAMES and the KIND of each value only;
//   - the configuration file (default foreign-secret-audit.config.json beside this script) holding the owner map: database -> owner, role
//     pattern -> owner (4 roles per database, see the role documents under infra/tofu/live/staging/frankfurt/agent-roles), secretref
//     product -> owner, exact secret variable -> owner, env file -> owner and names source, service -> owner, explicit shared secrets.
// Never read: any `.env`-style file that is not a template (refused, listed in `coverage.refusedEnvFiles`). Template and compose VALUES are
// parsed in memory to classify them (placeholder, reference, secretref, literal, database name, role name) and are never stored or printed.
//
// How a reference is judged (owner of the reference versus owner of the service):
//   - a database URL in a value: the database name and the user name are each mapped to an owner; a different owner = foreign;
//   - a `${VAR}` reference to a secret-like variable: owner from `secretOwners`; not listed = UNCLASSIFIED (never assumed own);
//   - `secretref:/<product>/<env>/<purpose>`: owner of <product> from `secretrefProducts`; not listed = UNCLASSIFIED;
//   - an env_file: owner from `envFiles`; a file of another owner is a foreign env file; its names are enumerated from the configured
//     template when there is one (each secret-like name is a foreign secret), otherwise the names are UNKNOWN (fail closed);
//     optional `perDomainOwners` on an env file entry annotates names with distinct per-domain/per-caller values (R1) and is checked
//     against the loading service owner (or sharedSecrets) so an annotated foreign value is reported rather than hidden;
//   - a name in `sharedSecrets` (or its optional `aliases`) whose owners list contains both sides is reported as `shared_allowlisted`
//     (never hidden, never counted).
// Fail closed: a service that is mapped but not found, found but not mapped, in an unreadable or unparsable file, in a root that was not
// supplied, or with an unclassified reference is `UNKNOWN`; a manifest file found on disk that the configuration neither lists nor ignores
// is `UNLISTED_MANIFEST`. With any of these the output says "UNKNOWN coverage" and `metric.foreign_secrets` is null unless a foreign
// secret was already counted. A 0 is only ever reported with complete coverage.
//
// Not parsed (declared in `notParsed`, not claimed): Terraform runtime secret blocks, GitHub workflow secrets, Kubernetes manifests, image-baked env.
//
// Exit codes: 0 complete coverage and 0 foreign secrets, 0 foreign env files, 0 unclassified; 1 at least one foreign secret or foreign env
// file; 2 bad usage or invalid configuration/input (nothing written); 3 coverage incomplete (UNKNOWN coverage) with no foreign finding.
//
// Usage:
//   node scripts/separation/foreign-secret-audit.mjs --root clinic=<dir> --root marketplace=<dir> --root provider=<dir> \
//        --root workspace=<dir> --root backend=<dir> [--config <file>] [--out <report.json>] [--negative-control]
// Offline self-tests: node --test scripts/separation/foreign-secret-audit.test.mjs
import { readFileSync, writeFileSync, readdirSync, lstatSync, existsSync } from 'node:fs';
import { join, resolve, dirname, isAbsolute, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scanWorkflowSecrets, judgeWorkflowSecrets, WF_EXIT } from './workflow-secret-refs.mjs';

export const TOOL = 'foreign-secret-audit';
export const TOOL_VERSION = '1.0.0';
export const LABEL = 'FIXTURE_TESTED';
export const EXIT = Object.freeze({ OK: 0, FOREIGN: 1, USAGE: 2, UNKNOWN_COVERAGE: 3 });
export const NOT_PARSED = Object.freeze([
  'Terraform runtime secret blocks (App Runner runtimeEnvironmentSecrets and similar)',
  'GitHub workflow secrets',
  'Kubernetes manifests',
  'environment baked into container images',
  'values of env files rendered on a host (names only exist where a template is configured)',
]);
const DEFAULT_CONFIG = join(dirname(fileURLToPath(import.meta.url)), 'foreign-secret-audit.config.json');
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.terraform', '.turbo']);
const MAX_FILES = 300000;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

export class AuditError extends Error {} // invalid usage or configuration: exit 2
class Unsupported extends Error {} // YAML outside the supported subset: the source becomes UNKNOWN

export const canonical = (v) => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
};
export const sha256hex = (s) => createHash('sha256').update(s).digest('hex');
const sortKeysDeep = (v) => (Array.isArray(v) ? v.map(sortKeysDeep) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeysDeep(v[k])])) : v);

// ---------------------------------------------------------------------------------------------------------------------------------
// Name and value classification (values are classified and dropped)
// ---------------------------------------------------------------------------------------------------------------------------------
const SECRET_NAME = /(PASSWORD|PASSWD|SECRET|TOKEN|PEPPER|PRIVATE_KEY|API_KEY|(^|_)KEY$|CREDENTIAL|DATABASE_URL|DB_URL|HMAC|SIGNING|ENCRYPTION)/i;
const NOT_SECRET_SUFFIX = /(_TTL|_SECONDS|_MS|_ENABLED|_MODE|_REQUIRED|_PATH|_FILE|_LENGTH|_HEADER|_NAME|_TAG|_HASH)$/i;
export const secretLike = (name) => SECRET_NAME.test(name) && !NOT_SECRET_SUFFIX.test(name);
const PLACEHOLDER = /^(\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*|<[^>]*>|@registry|changeme|replace[-_ ]?me|todo|tbd|none|null|\*{3,}|x{3,})$|change[-_]?me|placeholder|example|dummy|your[-_]/i;
const unquote = (v) => { const t = v.trim(); return /^(".*"|'.*')$/s.test(t) && t.length >= 2 ? t.slice(1, -1) : t; };

/** Parses `scheme://[user[:pw]@]host[:port]/db`; returns only non-secret parts (user, db, whether the password is a placeholder). */
export function parseDbUrl(value) {
  const m = /^(postgres(?:ql)?|mysql|mariadb):\/\/(?:([^:@/\s]+)(?::([^@/\s]*))?@)?([^/:\s?]+)(?::\d+)?\/([^?\s#]+)/i.exec(String(value).trim());
  if (!m) return null;
  const user = m[2] ?? null;
  const pw = m[3];
  return { user, db: m[5], passwordKind: pw === undefined || pw === '' ? 'none' : PLACEHOLDER.test(pw) ? 'placeholder' : 'literal' };
}
export function classifyValue(raw) {
  const v = unquote(String(raw ?? ''));
  if (v === '') return { kind: 'empty' };
  if (/^secretref:\//.test(v)) { const p = /^secretref:\/([^/\s]+)\//.exec(v); return { kind: 'secretref', product: p ? p[1] : null }; }
  const url = parseDbUrl(v);
  if (url) return { kind: 'dburl', ...url };
  if (PLACEHOLDER.test(v)) return { kind: 'placeholder' };
  return { kind: 'literal' };
}
const varRefs = (value) => { const out = new Set(); for (const m of String(value ?? '').matchAll(/\$\{([A-Za-z_][A-Za-z0-9_]*)|\$([A-Za-z_][A-Za-z0-9_]*)/g)) out.add(m[1] ?? m[2]); return [...out]; };

const TEMPLATE_NAME = /\.(example|template|sample|tmpl|dist)$/i;
const ENV_SUFFIX = '(example|template|sample|tmpl|dist|local|development|production|test|staging|pilot|prod|dev|aws|ci)';
const MANIFEST = new RegExp(`(^|/)(docker-compose[^/]*\\.ya?ml|compose[^/]*\\.ya?ml|\\.env|[^/]*\\.env|[^/]*\\.env\\.${ENV_SUFFIX}|env\\.[^/]*\\.${ENV_SUFFIX}|[^/]*\\.template)$`, 'i');
export const isTemplateName = (p) => TEMPLATE_NAME.test(p.split('/').pop());
export const isEnvLike = (p) => new RegExp(`(^|/)(\\.env|[^/]*\\.env|[^/]*\\.env\\.${ENV_SUFFIX}|env\\.[^/]*\\.${ENV_SUFFIX})$`, 'i').test(p) || /\.template$/i.test(p);

/** Names (and value kinds only) of a dotenv-style TEMPLATE. Refuses any file name that is not a template. Values are never returned. */
export function parseEnvNames(text, filePath = '') {
  if (filePath && isEnvLike(filePath) && !isTemplateName(filePath)) throw new AuditError(`REFUSED_ENV_FILE: ${filePath} is not a template (*.example, *.template, *.sample, *.tmpl, *.dist); values are never read`);
  const out = new Map();
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line);
    if (!m) continue;
    const c = classifyValue(m[2].replace(/\s+#.*$/, ''));
    out.set(m[1], c);
  }
  return out;
}

/**
 * Bare-name list of a per-domain template (one NAME per line, no `=`): returns { names, bad } where `bad` holds the 1-based line numbers of
 * non-comment, non-blank lines that are not a bare identifier (a line with `=` or a value is bad: fail closed, the text is never echoed).
 */
export function parseBareNames(text) {
  const names = []; const bad = [];
  text.replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
    const t = line.replace(/\s+#.*$/, '').trim();
    if (t === '' || t.startsWith('#')) return;
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(t)) names.push(t); else bad.push(i + 1);
  });
  return { names, bad };
}
const hasContentLines = (text) => text.replace(/\r\n?/g, '\n').split('\n').some((l) => { const t = l.trim(); return t !== '' && !t.startsWith('#'); });

// ---------------------------------------------------------------------------------------------------------------------------------
// YAML subset reader for compose files (block maps and lists, flow maps and lists, quoted and plain scalars, anchors, aliases, `<<`).
// Anything else (block scalars `|` `>`, tabs, multi-document, tags) throws Unsupported and the source becomes UNKNOWN. All scalars are strings.
// ---------------------------------------------------------------------------------------------------------------------------------
function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '\\' && q === '"') i++; else if (c === q) { if (q === "'" && line[i + 1] === "'") i++; else q = null; } continue; }
    if (c === '"' || c === "'") { if (i === 0 || ' \t:[{,-'.includes(line[i - 1])) q = c; continue; }
    if (c === '#' && (i === 0 || line[i - 1] === ' ' || line[i - 1] === '\t')) return line.slice(0, i);
  }
  return line;
}
function flowDepth(text) {
  let d = 0, q = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '\\' && q === '"') i++; else if (c === q) q = null; continue; }
    if ((c === '"' || c === "'") && (i === 0 || ' \t:[{,'.includes(text[i - 1]))) { q = c; continue; }
    if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') d--;
  }
  return d;
}
function scanKey(text) {
  if (text[0] === '"' || text[0] === "'") {
    const q = text[0];
    let i = 1;
    for (; i < text.length; i++) { if (text[i] === '\\' && q === '"') { i++; continue; } if (text[i] === q) break; }
    if (i >= text.length) return null;
    const m = /^\s*:(\s+(.*))?$/s.exec(text.slice(i + 1));
    return m ? { key: text.slice(1, i), rest: (m[2] ?? '').trim() } : null;
  }
  if (/^[\[{*&|>!%@`-]/.test(text) && !/^-[A-Za-z0-9_]/.test(text)) return null;
  const m = /^([^\s:#][^:]*?)\s*:(?:\s+(.*))?$/s.exec(text);
  return m ? { key: m[1].trim(), rest: (m[2] ?? '').trim() } : null;
}
function parseQuoted(s, i) {
  const q = s[i];
  let out = '';
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (q === '"' && c === '\\') {
      const n = s[++j];
      out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n === '0' ? '\0' : n === 'x' || n === 'u' || n === 'U' ? (() => { throw new Unsupported('unsupported escape'); })() : n;
      continue;
    }
    if (q === "'" && c === "'" && s[j + 1] === "'") { out += "'"; j++; continue; }
    if (c === q) return [out, j + 1];
    out += c;
  }
  throw new Unsupported('unterminated quoted scalar');
}
export function parseYamlSubset(text) {
  const lines = [];
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < raw.length; i++) {
    let s = stripComment(raw[i]).replace(/\s+$/, '');
    if (!s.trim()) continue;
    if (/^\s*\t/.test(s)) throw new Unsupported(`tab indentation at line ${i + 1}`);
    if (s.trim() === '---' && lines.length === 0) continue;
    if (s.trim() === '---' || s.trim() === '...') throw new Unsupported('multi-document yaml');
    const indent = s.length - s.trimStart().length;
    let t = s.trim();
    let depth = flowDepth(t);
    let j = i;
    while (depth > 0 && j + 1 < raw.length) { j++; const nx = stripComment(raw[j]).trim(); if (nx) t += ` ${nx}`; depth = flowDepth(t); }
    if (depth !== 0) throw new Unsupported(`unbalanced flow collection at line ${i + 1}`);
    lines.push({ indent, text: t, no: i + 1 });
    i = j;
  }
  let pos = 0;
  const anchors = new Map();

  function parseFlow(s, i0) {
    let i = i0;
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    const value = () => {
      ws();
      if (s[i] === '[') {
        i++; const arr = [];
        for (;;) { ws(); if (s[i] === ']') { i++; return arr; } arr.push(value()); ws(); if (s[i] === ',') i++; else if (s[i] !== ']') throw new Unsupported('flow list'); }
      }
      if (s[i] === '{') {
        i++; const obj = {};
        for (;;) {
          ws(); if (s[i] === '}') { i++; return obj; }
          let key;
          if (s[i] === '"' || s[i] === "'") [key, i] = parseQuoted(s, i);
          else { const st = i; while (i < s.length && !/[:,}]/.test(s[i])) i++; key = s.slice(st, i).trim(); }
          ws();
          if (s[i] !== ':') throw new Unsupported('flow map without a colon');
          i++;
          ws();
          obj[key] = s[i] === ',' || s[i] === '}' ? '' : value();
          ws(); if (s[i] === ',') i++; else if (s[i] !== '}') throw new Unsupported('flow map');
        }
      }
      if (s[i] === '"' || s[i] === "'") { const [v, n] = parseQuoted(s, i); i = n; return v; }
      if (s[i] === '*') { const st = ++i; while (i < s.length && /[A-Za-z0-9_-]/.test(s[i])) i++; const a = s.slice(st, i); if (!anchors.has(a)) throw new Unsupported(`unknown alias ${a}`); return anchors.get(a); }
      const st = i;
      while (i < s.length && !/[,\]}]/.test(s[i])) i++;
      return s.slice(st, i).trim();
    }
    const v = value();
    ws();
    return [v, i];
  }
  function inline(text) {
    const t = text.trim();
    if (t[0] === '&') { const m = /^&([A-Za-z0-9_-]+)\s*(.*)$/s.exec(t); const v = m[2] === '' ? null : inline(m[2]); anchors.set(m[1], v); return v; }
    if (t[0] === '*') { const a = t.slice(1).trim(); if (!anchors.has(a)) throw new Unsupported(`unknown alias ${a}`); return anchors.get(a); }
    if (t[0] === '[' || t[0] === '{') { const [v, n] = parseFlow(t, 0); if (t.slice(n).trim() !== '') throw new Unsupported('text after flow collection'); return v; }
    if (t[0] === '"' || t[0] === "'") { const [v, n] = parseQuoted(t, 0); if (t.slice(n).trim() !== '') throw new Unsupported('text after quoted scalar'); return v; }
    if (t[0] === '|' || t[0] === '>') throw new Unsupported('block scalar');
    if (t[0] === '!' ) throw new Unsupported('yaml tag');
    return t;
  }
  function node(minIndent) {
    const ln = lines[pos];
    if (!ln || ln.indent < minIndent) return null;
    if (ln.text === '-' || ln.text.startsWith('- ')) return list(ln.indent);
    if (scanKey(ln.text)) return map(ln.indent);
    pos++;
    return inline(ln.text);
  }
  function list(indent) {
    const out = [];
    while (pos < lines.length && lines[pos].indent === indent && (lines[pos].text === '-' || lines[pos].text.startsWith('- '))) {
      const ln = lines[pos];
      const rest = ln.text === '-' ? '' : ln.text.slice(2).trim();
      if (!rest) { pos++; out.push(node(indent + 1)); }
      else if (scanKey(rest)) { lines[pos] = { indent: indent + (ln.text.length - ln.text.slice(1).trimStart().length), text: rest, no: ln.no }; out.push(map(lines[pos].indent)); }
      else { pos++; out.push(inline(rest)); }
    }
    return out;
  }
  function map(indent) {
    const out = {};
    while (pos < lines.length && lines[pos].indent === indent) {
      const ln = lines[pos];
      const kv = scanKey(ln.text);
      if (!kv) throw new Unsupported(`expected a key at line ${ln.no}`);
      pos++;
      let val;
      let rest = kv.rest;
      let anchor = null;
      const am = /^&([A-Za-z0-9_-]+)\s*(.*)$/s.exec(rest);
      if (am) { anchor = am[1]; rest = am[2]; }
      if (rest === '') {
        const nx = lines[pos];
        if (nx && nx.indent > indent) val = node(indent + 1);
        else if (nx && nx.indent === indent && (nx.text === '-' || nx.text.startsWith('- '))) val = list(indent);
        else val = null;
      } else val = inline(rest);
      if (anchor) anchors.set(anchor, val);
      if (kv.key === '<<') { for (const m of Array.isArray(val) ? val : [val]) if (m && typeof m === 'object') for (const [k, v] of Object.entries(m)) if (!(k in out)) out[k] = v; }
      else out[kv.key] = val;
    }
    if (pos < lines.length && lines[pos].indent > indent) throw new Unsupported(`bad indentation at line ${lines[pos].no}`);
    return out;
  }
  if (lines.length === 0) return {};
  const first = lines[0].indent;
  const root = node(first);
  if (pos < lines.length) throw new Unsupported(`unparsed content at line ${lines[pos].no}`);
  return root;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------------------------------------------------------------
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function safeRel(p, what) {
  if (typeof p !== 'string' || p === '' || isAbsolute(p) || p.split(/[\\/]/).includes('..')) throw new AuditError(`${what}: path must be relative inside a root without ..: ${JSON.stringify(p)}`);
  return p.replace(/\\/g, '/');
}
export function validateConfig(cfg) {
  const need = (c, m) => { if (!c) throw new AuditError(`invalid configuration: ${m}`); };
  need(isObj(cfg) && cfg.schemaVersion === 1, 'schemaVersion must be 1');
  need(Array.isArray(cfg.owners) && cfg.owners.length > 0 && cfg.owners.every((o) => NAME_RE.test(o)), 'owners must be a non-empty list of names');
  const owners = new Set(cfg.owners);
  const own = (o, w) => need(owners.has(o), `${w}: unknown owner ${JSON.stringify(o)}`);
  need(isObj(cfg.databases), 'databases must be an object'); for (const [k, v] of Object.entries(cfg.databases)) own(v, `databases.${k}`);
  need(Array.isArray(cfg.roles), 'roles must be a list');
  for (const r of cfg.roles) {
    need(isObj(r) && typeof r.pattern === 'string' && typeof r.example === 'string', 'each role needs pattern and example');
    own(r.owner, `role ${r.pattern}`);
    let re; try { re = new RegExp(r.pattern); } catch { throw new AuditError(`invalid configuration: role pattern ${r.pattern}`); }
    need(re.test(r.example), `role example ${r.example} does not match its pattern`);
  }
  need(isObj(cfg.secretrefProducts), 'secretrefProducts must be an object'); for (const [k, v] of Object.entries(cfg.secretrefProducts)) own(v, `secretrefProducts.${k}`);
  need(isObj(cfg.secretOwners), 'secretOwners must be an object'); for (const [k, v] of Object.entries(cfg.secretOwners)) { need(/^[A-Za-z_][A-Za-z0-9_]*$/.test(k), `secretOwners key ${k}`); own(v, `secretOwners.${k}`); }
  need(Array.isArray(cfg.sharedSecrets), 'sharedSecrets must be a list');
  for (const s of cfg.sharedSecrets) {
    need(isObj(s) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(s.name) && Array.isArray(s.owners) && s.owners.length >= 2 && typeof s.reason === 'string' && s.reason.length > 0, 'each sharedSecret needs name, >= 2 owners and a reason');
    s.owners.forEach((o) => own(o, `sharedSecrets.${s.name}`));
    if (s.aliases !== undefined) need(Array.isArray(s.aliases) && s.aliases.length > 0 && s.aliases.every((a) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(a)), `sharedSecrets.${s.name}.aliases must be a non-empty list of env variable names`);
  }
  need(isObj(cfg.roots), 'roots must be an object (root name -> description)');
  const rootOk = (r, w) => need(typeof r === 'string' && cfg.roots[r] !== undefined, `${w}: unknown root ${JSON.stringify(r)}`);
  need(isObj(cfg.envFiles), 'envFiles must be an object');
  for (const [k, v] of Object.entries(cfg.envFiles)) {
    need(isObj(v), `envFiles.${k}`); own(v.owner, `envFiles.${k}`);
    if (v.names !== undefined) { need(isObj(v.names), `envFiles.${k}.names`); rootOk(v.names.root, `envFiles.${k}.names`); const p = safeRel(v.names.path, `envFiles.${k}.names`); need(isTemplateName(p), `envFiles.${k}.names: ${p} is not a template, env files with values are refused`); }
    if (v.perDomainOwners !== undefined) {
      need(isObj(v.perDomainOwners), `envFiles.${k}.perDomainOwners must be an object`);
      for (const [n, o] of Object.entries(v.perDomainOwners)) { need(/^[A-Za-z_][A-Za-z0-9_]*$/.test(n), `envFiles.${k}.perDomainOwners key ${n}`); own(o, `envFiles.${k}.perDomainOwners.${n}`); }
    }
  }
  need(Array.isArray(cfg.composeSets), 'composeSets must be a list');
  for (const s of cfg.composeSets) {
    need(isObj(s) && NAME_RE.test(s.id) && Array.isArray(s.files) && s.files.length > 0 && isObj(s.services), 'each composeSet needs id, files and services');
    for (const f of s.files) { rootOk(f.root, `composeSet ${s.id}`); safeRel(f.path, `composeSet ${s.id}`); }
    for (const [k, v] of Object.entries(s.services)) own(v, `composeSet ${s.id}.services.${k}`);
  }
  need(Array.isArray(cfg.templates), 'templates must be a list');
  for (const t of cfg.templates) {
    need(isObj(t) && NAME_RE.test(t.id), 'each template needs an id'); rootOk(t.root, `template ${t.id}`); own(t.owner, `template ${t.id}`);
    const p = safeRel(t.path, `template ${t.id}`); need(isTemplateName(p), `template ${t.id}: ${p} is not a template, env files with values are refused`);
    if (t.bareNames !== undefined) {
      need(isObj(t.bareNames) && Object.keys(t.bareNames).length > 0, `template ${t.id}.bareNames must be a non-empty object (name -> owning domain)`);
      for (const [n, o] of Object.entries(t.bareNames)) {
        need(/^[A-Za-z_][A-Za-z0-9_]*$/.test(n), `template ${t.id}.bareNames key ${n}`); own(o, `template ${t.id}.bareNames.${n}`);
        need(!cfg.sharedSecrets.some((x) => x.name === n || (Array.isArray(x.aliases) && x.aliases.includes(n))), `template ${t.id}.bareNames.${n} is a shared-group secret and may not be listed`);
      }
    }
  }
  need(Array.isArray(cfg.ignore), 'ignore must be a list');
  for (const g of cfg.ignore) { rootOk(g.root, 'ignore'); safeRel(g.prefix, 'ignore'); need(typeof g.reason === 'string' && g.reason.length > 0, 'ignore needs a reason'); }
  if (cfg.workflows !== undefined) {
    need(Array.isArray(cfg.workflows), 'workflows must be a list');
    for (const w of cfg.workflows) { need(isObj(w) && NAME_RE.test(w.id), 'each workflow needs an id'); rootOk(w.root, `workflow ${w.id}`); own(w.owner, `workflow ${w.id}`); safeRel(w.path, `workflow ${w.id}`); }
  }
  const ids = [...cfg.composeSets.map((s) => s.id), ...cfg.templates.map((t) => t.id), ...(cfg.workflows ?? []).map((w) => w.id)];
  need(new Set(ids).size === ids.length, 'duplicate composeSet/template id');
  return cfg;
}
export function loadConfig(file = DEFAULT_CONFIG) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch (e) { throw new AuditError(`cannot read configuration ${file}: ${e.code ?? e.message}`); }
  let cfg;
  try { cfg = JSON.parse(text); } catch { throw new AuditError(`configuration ${file} is not valid JSON`); }
  return validateConfig(cfg);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Reading sources and discovering manifests
// ---------------------------------------------------------------------------------------------------------------------------------
function makeReader(roots) {
  const hashes = new Map();
  const read = (root, rel) => {
    const base = roots[root];
    if (!base) return { error: `ROOT_NOT_PROVIDED:${root}` };
    const p = safeRel(rel, 'read');
    const abs = resolve(base, p);
    if (abs !== resolve(base) && !abs.startsWith(resolve(base) + sep)) throw new AuditError(`path escapes root: ${root}:${rel}`);
    let st;
    try { st = lstatSync(abs); } catch { return { error: `SOURCE_MISSING:${root}:${p}` }; }
    if (!st.isFile()) return { error: `SOURCE_NOT_A_FILE:${root}:${p}` };
    if (st.size > MAX_FILE_BYTES) return { error: `SOURCE_TOO_LARGE:${root}:${p}` };
    const text = readFileSync(abs, 'utf8');
    hashes.set(`${root}:${p}`, { root, path: p, bytes: st.size, sha256: sha256hex(text) });
    return { text };
  };
  return { read, hashes };
}
export function discoverManifests(base) {
  const out = [];
  let count = 0;
  const walk = (dir, rel) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (e.isSymbolicLink()) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(join(dir, e.name), r); }
      else if (e.isFile()) { if (++count > MAX_FILES) throw new AuditError('discovery limit exceeded'); if (MANIFEST.test(r)) out.push(r); }
    }
  };
  walk(base, '');
  return out.sort();
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Model: services per compose set / template, then judgement
// ---------------------------------------------------------------------------------------------------------------------------------
const asEnvMap = (v) => {
  if (v == null) return {};
  if (Array.isArray(v)) { const o = {}; for (const e of v) { const m = /^([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/s.exec(String(e)); if (!m) throw new Unsupported('environment list entry'); o[m[1]] = m[2] ?? ''; } return o; }
  if (isObj(v)) { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = x == null ? '' : typeof x === 'string' ? x : (() => { throw new Unsupported(`environment value of ${k} is not a scalar`); })(); return o; }
  throw new Unsupported('environment is neither a map nor a list');
};
const asEnvFiles = (v) => {
  if (v == null) return [];
  const arr = Array.isArray(v) ? v : [v];
  return arr.map((e) => (typeof e === 'string' ? { path: e, required: true } : isObj(e) && typeof e.path === 'string' ? { path: e.path, required: e.required !== 'false' } : (() => { throw new Unsupported('env_file entry'); })()));
};
const asNames = (v) => (v == null ? [] : (Array.isArray(v) ? v : Object.keys(v)).map((e) => (typeof e === 'string' ? e : isObj(e) && typeof e.source === 'string' ? e.source : (() => { throw new Unsupported('secrets entry'); })())));

function buildComposeSet(set, reader) {
  const merged = new Map();
  let failure = null;
  for (const f of set.files) {
    const r = reader.read(f.root, f.path);
    if (r.error) { failure = r.error; break; }
    let doc;
    try { doc = parseYamlSubset(r.text); } catch (e) { if (e instanceof Unsupported) { failure = `PARSE_ERROR:${f.root}:${f.path}:${e.message}`; break; } throw e; }
    if (!isObj(doc) || !isObj(doc.services)) { failure = `NO_SERVICES:${f.root}:${f.path}`; break; }
    try {
      for (const [id, s] of Object.entries(doc.services)) {
        if (!isObj(s)) { failure = `PARSE_ERROR:${f.root}:${f.path}:service ${id} is not a map`; break; }
        const cur = merged.get(id) ?? { env: {}, envFiles: [], secrets: [], profiles: [] };
        Object.assign(cur.env, asEnvMap(s.environment));
        cur.envFiles.push(...asEnvFiles(s.env_file));
        cur.secrets.push(...asNames(s.secrets));
        if (Array.isArray(s.profiles)) cur.profiles.push(...s.profiles.map(String));
        merged.set(id, cur);
      }
    } catch (e) { if (e instanceof Unsupported) failure = `PARSE_ERROR:${f.root}:${f.path}:${e.message}`; else throw e; }
    if (failure) break;
  }
  const services = [];
  for (const [id, owner] of Object.entries(set.services).sort()) {
    if (failure) services.push({ set: set.id, id, owner, status: 'UNKNOWN', reasons: [failure] });
    else if (!merged.has(id)) services.push({ set: set.id, id, owner, status: 'UNKNOWN', reasons: ['SERVICE_NOT_FOUND'] });
    else services.push({ set: set.id, id, owner, status: 'PARSED', reasons: [], ...merged.get(id) });
  }
  if (!failure) for (const id of [...merged.keys()].sort()) if (!(id in set.services)) services.push({ set: set.id, id, owner: null, status: 'UNKNOWN', reasons: ['UNMAPPED_SERVICE'] });
  return services;
}
function buildTemplate(t, reader) {
  const r = reader.read(t.root, t.path);
  if (r.error) return { set: t.id, id: t.id, owner: t.owner, status: 'UNKNOWN', reasons: [r.error] };
  if (t.bareNames) {
    const { names, bad } = parseBareNames(r.text);
    if (bad.length) return { set: t.id, id: t.id, owner: t.owner, status: 'UNKNOWN', reasons: [`UNPARSABLE_LINE:${t.root}:${t.path}:${bad.slice(0, 5).join(',')}`] };
    if (names.length === 0) return { set: t.id, id: t.id, owner: t.owner, status: 'UNKNOWN', reasons: [`NO_NAMES_PARSED:${t.root}:${t.path}`] };
    return { set: t.id, id: t.id, owner: t.owner, status: 'PARSED', reasons: [], bareList: [...new Set(names)].sort(), bareOwners: t.bareNames, env: {}, envFiles: [], secrets: [], profiles: [] };
  }
  const tpl = parseEnvNames(r.text, t.path);
  if (tpl.size === 0 && hasContentLines(r.text)) return { set: t.id, id: t.id, owner: t.owner, status: 'UNKNOWN', reasons: [`NO_NAMES_PARSED:${t.root}:${t.path}`] };
  return { set: t.id, id: t.id, owner: t.owner, status: 'PARSED', reasons: [], template: tpl, env: {}, envFiles: [], secrets: [], profiles: [] };
}

// GitHub workflow (optional `workflows` list in the configuration): an unreadable or unparsed workflow is UNKNOWN, never a zero.
function buildWorkflow(w, reader, cfg) {
  const base = { set: w.id, id: w.id, owner: w.owner, profiles: [] };
  const r = reader.read(w.root, w.path);
  if (r.error) return { ...base, status: 'UNKNOWN', reasons: [r.error] };
  let verdict;
  try { verdict = judgeWorkflowSecrets(scanWorkflowSecrets(r.text), w.owner, cfg); } catch { return { ...base, status: 'UNKNOWN', reasons: [`WORKFLOW_SCAN_FAILED:${w.root}:${w.path}`] }; }
  return { ...base, status: 'PARSED', reasons: [], wf: verdict };
}

function ownerOfDb(cfg, db) { return cfg.databases[db] ?? null; }
function ownerOfRole(cfg, user) { for (const r of cfg.roles) if (new RegExp(r.pattern).test(user)) return r.owner; return null; }

/** Judges every reference of one parsed service. Returns { refs, findings, unknown, literal }. Names only. */
function judgeService(cfg, svc, namesCache) {
  const findings = [];
  const unknown = [];
  const literal = [];
  let refs = 0;
  const seen = new Set();
  const add = (name, refOwner, how, detail) => {
    refs++;
    const key = `${name}|${how}|${detail ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (refOwner === null) { unknown.push({ name, how, detail: detail ?? null }); findings.push({ kind: 'unclassified', name, how, detail: detail ?? null, serviceOwner: svc.owner, refOwner: null }); return; }
    if (refOwner === svc.owner) return;
    const shared = cfg.sharedSecrets.find((s) => (s.name === name || (Array.isArray(s.aliases) && s.aliases.includes(name))) && s.owners.includes(svc.owner) && s.owners.includes(refOwner));
    findings.push({ kind: shared ? 'shared_allowlisted' : 'foreign_secret', name, how, detail: detail ?? null, serviceOwner: svc.owner, refOwner });
  };
  const judgeValue = (key, value, ownIfPlain) => {
    const c = classifyValue(value);
    if (c.kind === 'dburl') {
      if (!PLACEHOLDER.test(c.db)) add(key, ownerOfDb(cfg, c.db), 'database', c.db);
      if (c.user && !PLACEHOLDER.test(c.user)) add(key, ownerOfRole(cfg, c.user), 'role', c.user);
      if (c.passwordKind === 'literal') literal.push(key);
    } else if (c.kind === 'secretref') {
      add(key, c.product && cfg.secretrefProducts[c.product] ? cfg.secretrefProducts[c.product] : null, 'secretref', c.product);
    } else if (c.kind === 'literal') { if (secretLike(key)) literal.push(key); if (ownIfPlain && secretLike(key)) add(key, svc.owner, 'declared'); }
    else if (ownIfPlain && secretLike(key)) add(key, svc.owner, 'declared');
    for (const v of varRefs(value)) if (c.kind === 'dburl' || secretLike(v) || v in cfg.secretOwners) add(v, cfg.secretOwners[v] ?? null, 'variable', key);
  };
  for (const [k, v] of Object.entries(svc.env)) judgeValue(k, v, true);
  for (const s of svc.secrets) add(s, cfg.secretOwners[s] ?? null, 'compose_secret');
  for (const f of svc.envFiles) {
    const e = cfg.envFiles[f.path];
    if (!e) { refs++; unknown.push({ name: f.path, how: 'env_file', detail: 'ENV_FILE_NOT_IN_CONFIG' }); findings.push({ kind: 'unclassified', name: f.path, how: 'env_file', detail: 'ENV_FILE_NOT_IN_CONFIG', serviceOwner: svc.owner, refOwner: null }); continue; }
    if (e.owner === svc.owner) {
      refs++;
      if (e.perDomainOwners) {
        const names = e.names ? namesCache.get(`${e.names.root}:${e.names.path}`) : null;
        for (const [n, o] of Object.entries(e.perDomainOwners)) if (!names || names.error || names.map.has(n)) add(n, o, 'env_file_per_domain', f.path);
      }
      continue;
    }
    findings.push({ kind: 'foreign_env_file', name: f.path, how: 'env_file', detail: f.required ? 'required' : 'optional', serviceOwner: svc.owner, refOwner: e.owner });
    if (!e.names) { unknown.push({ name: f.path, how: 'env_file', detail: 'FOREIGN_ENV_FILE_NAMES_UNKNOWN' }); continue; }
    const nk = `${e.names.root}:${e.names.path}`;
    const names = namesCache.get(nk);
    if (!names || names.error) { unknown.push({ name: f.path, how: 'env_file', detail: names ? names.error : 'NAMES_NOT_LOADED' }); continue; }
    for (const [n, c] of names.map) if (secretLike(n) || c.kind === 'secretref' || c.kind === 'dburl') add(n, (e.perDomainOwners && e.perDomainOwners[n]) || e.owner, 'env_file', f.path);
  }
  if (svc.bareList) {
    for (const n of svc.bareList) {
      const o = Object.prototype.hasOwnProperty.call(svc.bareOwners, n) ? svc.bareOwners[n] : undefined;
      if (o !== undefined) add(n, o, 'template_name', null);
      else { refs++; findings.push({ kind: 'foreign_secret', name: n, how: 'template_name_not_allowed', detail: null, serviceOwner: svc.owner, refOwner: cfg.secretOwners[n] ?? 'unlisted' }); }
    }
  }
  if (svc.template) for (const [k, c] of svc.template) judgeValue(k, c.kind === 'secretref' ? `secretref:/${c.product}/x/x` : c.kind === 'dburl' ? `postgresql://${c.user ? `${c.user}@` : ''}h/${c.db}` : c.kind === 'literal' ? 'literal' : '', true);
  return { refs, findings, unknown, literal };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------------------------------------------------------------
export function runAudit({ config, roots, negativeControl = false, discover = true }) {
  validateConfig(config);
  const reader = makeReader(roots);
  const services = [];
  for (const s of config.composeSets) services.push(...buildComposeSet(s, reader));
  for (const t of config.templates) services.push(buildTemplate(t, reader));
  for (const w of config.workflows ?? []) services.push(buildWorkflow(w, reader, config));

  // names sources for foreign env files
  const namesCache = new Map();
  for (const e of Object.values(config.envFiles)) {
    if (!e.names) continue;
    const k = `${e.names.root}:${e.names.path}`;
    if (namesCache.has(k)) continue;
    const r = reader.read(e.names.root, e.names.path);
    namesCache.set(k, r.error ? { error: r.error } : { map: parseEnvNames(r.text, e.names.path) });
  }

  let control = null;
  if (negativeControl) {
    const target = services.find((s) => s.status === 'PARSED' && s.owner);
    const otherDb = target ? Object.keys(config.databases).sort().find((d) => config.databases[d] !== target.owner) : null;
    if (target && otherDb) { target.env = { ...target.env, NEGATIVE_CONTROL_DATABASE_URL: `postgresql://db.invalid:5432/${otherDb}` }; control = { injectedInto: `${target.set}/${target.id}`, injectedDatabase: otherDb }; }
    else control = { injectedInto: null, injectedDatabase: null };
  }

  const serviceReports = [];
  const allFindings = [];
  const literalNames = new Set();
  for (const svc of services) {
    const rep = { set: svc.set, service: svc.id, owner: svc.owner, status: svc.status, reasons: [...svc.reasons], profiles: [...new Set(svc.profiles ?? [])].sort(), references: 0, foreign_secrets: 0, foreign_env_files: 0, shared_allowlisted: 0, unclassified: 0 };
    if (svc.status === 'PARSED') {
      const j = svc.wf
        ? { refs: svc.wf.foreign.length + svc.wf.unclassified.length, literal: [], unknown: [...svc.wf.unclassified.map((n) => ({ name: n, how: 'workflow_secret', detail: null })), ...svc.wf.unknown.map((u) => ({ name: u, how: 'workflow', detail: null }))],
            findings: [...svc.wf.foreign.map((n) => ({ kind: 'foreign_secret', name: n, how: 'workflow_secret', detail: null, serviceOwner: svc.owner, refOwner: null })), ...svc.wf.unclassified.map((n) => ({ kind: 'unclassified', name: n, how: 'workflow_secret', detail: null, serviceOwner: svc.owner, refOwner: null }))] }
        : judgeService(config, svc, namesCache);
      rep.references = j.refs;
      const fs = new Set();
      for (const f of j.findings) {
        allFindings.push({ set: svc.set, service: svc.id, ...f });
        if (f.kind === 'foreign_secret') fs.add(f.name);
        else if (f.kind === 'foreign_env_file') rep.foreign_env_files++;
        else if (f.kind === 'shared_allowlisted') rep.shared_allowlisted++;
        else if (f.kind === 'unclassified') rep.unclassified++;
      }
      rep.foreign_secrets = fs.size;
      for (const u of j.unknown) rep.reasons.push(`UNCLASSIFIED:${u.how}:${u.name}${u.detail ? `:${u.detail}` : ''}`);
      if (j.unknown.length) rep.status = 'UNKNOWN';
      for (const n of j.literal) literalNames.add(`${svc.set}/${svc.id}:${n}`);
    }
    rep.reasons = [...new Set(rep.reasons)].sort();
    serviceReports.push(rep);
  }
  serviceReports.sort((a, b) => (a.set + '/' + a.service < b.set + '/' + b.service ? -1 : 1));
  allFindings.sort((a, b) => canonical(a) < canonical(b) ? -1 : 1);

  // discovery of manifests the configuration neither lists nor ignores
  const listed = new Set();
  for (const s of config.composeSets) for (const f of s.files) listed.add(`${f.root}:${f.path}`);
  for (const t of config.templates) listed.add(`${t.root}:${t.path}`);
  for (const w of config.workflows ?? []) listed.add(`${w.root}:${w.path}`);
  for (const e of Object.values(config.envFiles)) if (e.names) listed.add(`${e.names.root}:${e.names.path}`);
  const unlisted = [];
  const refused = [];
  const ignored = [];
  const rootsSeen = {};
  for (const root of Object.keys(config.roots).sort()) {
    rootsSeen[root] = { provided: Boolean(roots[root]), manifestsFound: null };
    if (!roots[root] || !discover) continue;
    const found = discoverManifests(roots[root]);
    rootsSeen[root].manifestsFound = found.length;
    for (const p of found) {
      if (listed.has(`${root}:${p}`)) continue;
      const ig = config.ignore.find((g) => g.root === root && (p === g.prefix || p.startsWith(g.prefix.endsWith('/') ? g.prefix : `${g.prefix}/`) || p.startsWith(g.prefix)));
      if (ig) { ignored.push({ root, path: p, reason: ig.reason }); continue; }
      if (isEnvLike(p) && !isTemplateName(p)) refused.push({ root, path: p });
      else unlisted.push({ root, path: p });
    }
  }

  const foreign = new Set(allFindings.filter((f) => f.kind === 'foreign_secret').map((f) => `${f.set}|${f.service}|${f.name}`)).size;
  const foreignEnvFiles = allFindings.filter((f) => f.kind === 'foreign_env_file').length;
  const unclassified = allFindings.filter((f) => f.kind === 'unclassified').length;
  const shared = allFindings.filter((f) => f.kind === 'shared_allowlisted').length;
  const unknownServices = serviceReports.filter((s) => s.status === 'UNKNOWN').length;
  const missingRoots = Object.keys(rootsSeen).filter((r) => !rootsSeen[r].provided);
  const complete = unknownServices === 0 && unlisted.length === 0 && refused.length === 0 && missingRoots.length === 0;
  const exit = foreign > 0 || foreignEnvFiles > 0 ? EXIT.FOREIGN : !complete ? EXIT.UNKNOWN_COVERAGE : EXIT.OK;

  const report = {
    tool: TOOL, toolVersion: TOOL_VERSION, label: LABEL, criterionClaim: 'NONE', registersEvidence: false,
    namesOnly: true, notParsed: [...NOT_PARSED],
    coverageStatus: complete ? 'COMPLETE' : 'UNKNOWN coverage',
    coverage: {
      roots: rootsSeen,
      services: serviceReports.map((s) => ({ set: s.set, service: s.service, owner: s.owner, status: s.status, reasons: s.reasons, profiles: s.profiles, references: s.references })),
      servicesTotal: serviceReports.length, servicesParsed: serviceReports.length - unknownServices, servicesUnknown: unknownServices,
      unlistedManifests: unlisted, refusedEnvFiles: refused, ignoredManifests: ignored.sort((a, b) => (a.root + a.path < b.root + b.path ? -1 : 1)),
    },
    foreignBySet: Object.fromEntries([...new Set(allFindings.filter((f) => f.kind === 'foreign_secret').map((f) => f.set))].sort().map((k) => [k, new Set(allFindings.filter((f) => f.kind === 'foreign_secret' && f.set === k).map((f) => `${f.service}|${f.name}`)).size])),
    summary: { foreign_secrets: foreign, foreign_env_files: foreignEnvFiles, unclassified_references: unclassified, shared_allowlisted: shared, literal_secret_names: literalNames.size, coverage_complete: complete },
    metric: { foreign_secrets: complete ? foreign : foreign > 0 ? foreign : null },
    perService: serviceReports.filter((s) => s.status === 'PARSED' || s.references > 0).map((s) => ({ set: s.set, service: s.service, owner: s.owner, foreign_secrets: s.foreign_secrets, foreign_env_files: s.foreign_env_files, shared_allowlisted: s.shared_allowlisted, unclassified: s.unclassified })),
    findings: allFindings,
    literalSecretNames: [...literalNames].sort(),
    inputs: [...reader.hashes.values()].sort((a, b) => (a.root + a.path < b.root + b.path ? -1 : 1)),
    exit,
  };
  if (negativeControl) report.negativeControl = { ...control };
  report.reportSha256 = sha256hex(canonical(report));
  return sortKeysDeep(report);
}

/** Runs the audit twice (clean, injected) and returns the injected report with the control verdict. Fired = the count grew by at least 1. */
export function runWithNegativeControl(opts) {
  const base = runAudit({ ...opts, negativeControl: false });
  const inj = runAudit({ ...opts, negativeControl: true });
  const fired = inj.summary.foreign_secrets > base.summary.foreign_secrets;
  const out = { ...inj, negativeControl: { ...inj.negativeControl, baselineForeign: base.summary.foreign_secrets, injectedForeign: inj.summary.foreign_secrets, fired } };
  delete out.reportSha256;
  out.reportSha256 = sha256hex(canonical(out));
  return sortKeysDeep(out);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------------------------------------------
export function parseArgs(argv) {
  const o = { roots: {}, config: DEFAULT_CONFIG, out: null, negativeControl: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') { const v = argv[++i] ?? ''; const m = /^([A-Za-z0-9_-]+)=(.+)$/.exec(v); if (!m) throw new AuditError('--root needs name=<dir>'); if (m[1] in o.roots) throw new AuditError(`--root ${m[1]} given twice`); o.roots[m[1]] = resolve(m[2]); }
    else if (a === '--config') { o.config = argv[++i]; if (!o.config) throw new AuditError('--config needs a file'); }
    else if (a === '--out') { o.out = argv[++i]; if (!o.out) throw new AuditError('--out needs a file'); }
    else if (a === '--negative-control') o.negativeControl = true;
    else throw new AuditError(`unknown argument ${a}`);
  }
  return o;
}
export function main(argv = process.argv.slice(2), io = { stdout: (s) => process.stdout.write(s), stderr: (s) => process.stderr.write(s) }) {
  let report;
  try {
    const o = parseArgs(argv);
    const config = loadConfig(o.config);
    for (const [r, d] of Object.entries(o.roots)) { if (!(r in config.roots)) throw new AuditError(`--root ${r} is not a root of the configuration`); if (!existsSync(d) || !lstatSync(d).isDirectory()) throw new AuditError(`--root ${r}: not a directory`); }
    report = o.negativeControl ? runWithNegativeControl({ config, roots: o.roots }) : runAudit({ config, roots: o.roots });
    const text = `${JSON.stringify(report, null, 2)}\n`;
    if (o.out) writeFileSync(o.out, text); else io.stdout(text);
    io.stderr(`${TOOL} ${LABEL}: ${report.coverageStatus}; foreign_secrets=${report.summary.foreign_secrets} foreign_env_files=${report.summary.foreign_env_files} unclassified=${report.summary.unclassified_references}; exit ${report.exit}\n`);
    return report.exit;
  } catch (e) {
    if (e instanceof AuditError) { io.stderr(`${TOOL}: ${e.message}\n`); return EXIT.USAGE; }
    throw e;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
