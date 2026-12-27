#!/usr/bin/env node
// AH-C2 P12-02-0: read-only static scan of Marketplace sends and inbound sites that do NOT go through notify.send / notify.sendDirect / notify.sendSecure.
// Sibling of ah-c2-p12-01-w1-callsites.mjs (that file is not edited). Design: _docs/separation/P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md section 5 (static scan row) and section 6 (acceptance measure 2 and 3).
// Read-only: reads TypeScript from a marketplace checkout (working tree, or a git ref with --ref, which never touches the working tree); writes nothing unless --json is given.
// Usage: node _docs/separation/tools/ah-c2-p12-02-sends-scan.mjs --marketplace <checkout> [--ref <git ref>] [--json out.json] [--expect U/C/I|none] [--quiet]
// Pin (STATIC baseline): marketplace origin/main 56f072b7c15bc6efecb89363fecaef17d1576b6b -> 15 uncovered sends, 4 covered, 2 inbound sites. Default --expect is 15/4/2; use --expect 0/4/0 for the target after P12-02-5a to -6; --expect none to only print.
//
// What is counted (all STATIC, lower bound, exact patterns, comments blanked before matching, spec/test files excluded):
//   uncovered send - `hub.send(`, `hub.sendWithFailover(`, `hub.adapter(<x>).send(` (a bare `adapter(` is NOT matched: GrowthAdapter code uses it),
//                    and `<notifier>.service.dispatch(` / `<notifier>.dispatch(` in a file whose `createPlatformNotifier(` first argument is NOT the port-backed shim
//                    (an identifier containing "shim", case-insensitive; design section 2.4). With the shim as first argument the dispatch is covered by notify.sendDirect and is not counted.
//   covered send   - `engagement.notify(` inside the 17 W1 module directories (the P12-01 scope; `notify.send` is reached through the library EngagementService). Baseline 4.
//   inbound        - `hub.receive(` and `hub.onInbound(`. Baseline 2.
// Not counted (read-only allow-list): `hub.adapter('WHATSAPP').mode`, `hub.channelMode`, any `.mode`; `hub.setConfigSource` is listed separately (design Q4), never as a send.
// Informational, never part of the three totals: `engagement.notify(` outside the 17 modules (reported as engagementNotifyOutside17 so a reader sees they exist; their disposition is not decided here).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const MODULES_17 = ['channel-config', 'channels', 'comms', 'content-i18n', 'continuity', 'engagement', 'growth', 'messaging', 'ops', 'partner-leads', 'passport-v2-g1', 'passport-v3-g4', 'patient', 'patient-trust', 'providers', 'qualification', 'webhooks'];
export const PIN = { marketplace: '56f072b7c15bc6efecb89363fecaef17d1576b6b', expected: { uncovered: 15, covered: 4, inbound: 2 } };
const SRC = 'apps/api/src';

const isTestFile = (rel) => /\.(spec|test|int\.spec|e2e-spec)\.[cm]?[tj]sx?$/.test(rel) || /(^|\/)(__tests__|test|tests|node_modules|dist)\//.test(rel);

// Blank comments (keep newlines and string contents) so a pattern in a comment never counts and line numbers stay exact.
export function stripComments(src) {
  let out = '';
  let i = 0;
  let q = null; // quote char when inside a string/template
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (q) {
      out += c;
      if (c === '\\') { out += n ?? ''; i += 2; continue; }
      if (c === q) q = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { q = c; out += c; i++; continue; }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') { out += ' '; i++; } continue; }
    if (c === '/' && n === '*') {
      out += '  '; i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { out += src[i] === '\n' ? '\n' : ' '; i++; }
      out += '  '; i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

const lineAt = (text, idx) => text.slice(0, idx).split('\n').length;
// First argument of the call whose '(' is at openIdx: text up to the first top-level comma or closing paren.
function firstArg(text, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { depth--; if (depth === 0) return text.slice(openIdx + 1, i).trim(); }
    else if (c === ',' && depth === 1) return text.slice(openIdx + 1, i).trim();
  }
  return '';
}
const moduleOf = (rel) => {
  const m = rel.match(/^apps\/api\/src\/([^/]+)\//);
  return m ? m[1] : null;
};

const HUB_SEND = /(?<![\w$])hub\s*\.\s*(sendWithFailover|send)\s*\(/g;
const HUB_ADAPTER_SEND = /(?<![\w$])hub\s*\.\s*adapter\s*\((?:[^()]|\([^()]*\))*\)\s*\.\s*send\s*\(/g;
const NOTIFIER_CTOR = /(?<![\w$])createPlatformNotifier\s*\(/g;
const NOTIFIER_DISPATCH = /(?<![\w$])notifier\s*\.\s*(?:service\s*\.\s*)?dispatch\s*\(/g;
const HUB_RECEIVE = /(?<![\w$])hub\s*\.\s*receive\s*\(/g;
const HUB_ONINBOUND = /(?<![\w$])hub\s*\.\s*onInbound\s*\(/g;
const ENGAGEMENT_NOTIFY = /(?<![\w$])engagement\s*\.\s*notify\s*\(/g;
const SET_CONFIG_SOURCE = /(?<![\w$])hub\s*\.\s*setConfigSource\s*\(/g;

// Scan one file's text. Returns site lists; pure function so the self-test can drive it with fixtures.
export function scanSource(text, rel) {
  const t = stripComments(text);
  const mod = moduleOf(rel);
  const in17 = mod !== null && MODULES_17.includes(mod);
  const uncovered = [];
  const covered = [];
  const inbound = [];
  const configSource = [];
  const outside17 = [];
  const add = (list, re, kind) => { for (const m of t.matchAll(re)) list.push({ file: rel, line: lineAt(t, m.index), kind: kind === 'hub.send' && m[1] === 'sendWithFailover' ? 'hub.sendWithFailover' : kind, module: mod }); };
  add(uncovered, HUB_SEND, 'hub.send');
  add(uncovered, HUB_ADAPTER_SEND, 'hub.adapter(x).send');
  const ctors = [...t.matchAll(NOTIFIER_CTOR)].map((m) => ({ line: lineAt(t, m.index), first: firstArg(t, m.index + m[0].length - 1) }));
  const shimmed = ctors.length > 0 && ctors.every((c) => /shim/i.test(c.first));
  // dispatch counts only in a file that builds a notifier, and only when at least one notifier is not the shim
  if (ctors.length > 0 && !shimmed) add(uncovered, NOTIFIER_DISPATCH, 'notifier.dispatch');
  add(inbound, HUB_RECEIVE, 'hub.receive');
  add(inbound, HUB_ONINBOUND, 'hub.onInbound');
  add(configSource, SET_CONFIG_SOURCE, 'hub.setConfigSource');
  if (in17) add(covered, ENGAGEMENT_NOTIFY, 'engagement.notify');
  else add(outside17, ENGAGEMENT_NOTIFY, 'engagement.notify');
  return { uncovered, covered, inbound, configSource, outside17, notifiers: ctors.map((c) => ({ file: rel, line: c.line, shim: /shim/i.test(c.first) })) };
}

export function scanFiles(files) {
  const acc = { uncovered: [], covered: [], inbound: [], configSource: [], outside17: [], notifiers: [] };
  for (const { rel, text } of files) {
    if (isTestFile(rel) || !/\.[cm]?tsx?$/.test(rel)) continue;
    const r = scanSource(text, rel);
    for (const k of Object.keys(acc)) acc[k].push(...r[k]);
  }
  const byPos = (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line);
  for (const k of Object.keys(acc)) acc[k].sort(byPos);
  return {
    totals: { uncovered: acc.uncovered.length, covered: acc.covered.length, inbound: acc.inbound.length, engagementNotifyOutside17: acc.outside17.length, notifierConstructions: acc.notifiers.length, setConfigSource: acc.configSource.length },
    sites: acc,
  };
}

function readCheckout(root) {
  const base = path.join(root, SRC);
  if (!fs.existsSync(base)) throw new Error(`missing source dir: ${base}`);
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'dist') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.[cm]?tsx?$/.test(e.name)) out.push({ rel: path.relative(root, p).split(path.sep).join('/'), text: fs.readFileSync(p, 'utf8') });
    }
  };
  walk(base);
  return out;
}

function readRef(root, ref) {
  const git = (args, input) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 });
  const sha = git(['rev-parse', '--verify', `${ref}^{commit}`]).trim();
  const names = git(['ls-tree', '-r', '--name-only', sha, '--', SRC]).split('\n').filter((n) => /\.[cm]?tsx?$/.test(n) && !isTestFile(n));
  const out = [];
  for (const n of names) out.push({ rel: n, text: git(['show', `${sha}:${n}`]) });
  return { files: out, sha };
}

function main() {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  if (process.argv.includes('--help') || !arg('--marketplace')) {
    console.error('usage: node _docs/separation/tools/ah-c2-p12-02-sends-scan.mjs --marketplace <checkout> [--ref <git ref>] [--json out.json] [--expect U/C/I|none] [--quiet]');
    process.exit(2);
  }
  const root = path.resolve(arg('--marketplace'));
  let files; let sha = null;
  try {
    if (arg('--ref')) ({ files, sha } = readRef(root, arg('--ref')));
    else files = readCheckout(root);
  } catch (e) { console.error(String(e.message ?? e)); process.exit(2); }
  const res = scanFiles(files);
  const expectRaw = arg('--expect') ?? `${PIN.expected.uncovered}/${PIN.expected.covered}/${PIN.expected.inbound}`;
  let expectOk = true;
  let expected = null;
  if (expectRaw !== 'none') {
    const [u, c, i] = expectRaw.split('/').map(Number);
    expected = { uncovered: u, covered: c, inbound: i };
    expectOk = [u, c, i].every(Number.isInteger) && res.totals.uncovered === u && res.totals.covered === c && res.totals.inbound === i;
  }
  const report = { schema: 'ah-c2-p12-02-sends-scan/1', label: 'STATIC', ref: sha, pinnedMarketplace: PIN.marketplace, expected, ok: expectOk, ...res };
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(report, null, 2) + '\n');
  if (!process.argv.includes('--quiet')) {
    const line = (s) => `  ${s.file}:${s.line}  ${s.kind}`;
    console.log(`uncovered sends ${res.totals.uncovered}`); res.sites.uncovered.forEach((s) => console.log(line(s)));
    console.log(`covered sends (engagement.notify in the 17 modules) ${res.totals.covered}`); res.sites.covered.forEach((s) => console.log(line(s)));
    console.log(`inbound sites ${res.totals.inbound}`); res.sites.inbound.forEach((s) => console.log(line(s)));
    console.log(`info: engagement.notify outside the 17 modules ${res.totals.engagementNotifyOutside17}; notifier constructions ${res.totals.notifierConstructions}; hub.setConfigSource ${res.totals.setConfigSource}`);
    console.log(expected ? `expected ${expectRaw}: ${expectOk ? 'OK' : 'MISMATCH'}` : 'expected: none (print only)');
  }
  process.exit(expectOk ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
