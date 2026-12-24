#!/usr/bin/env node
// W401: whole-tree known-token-format scan, the same floor as the "public repository hygiene" test in
// apps/api/src/common/repo-hygiene-ratchets.node.test.ts. Runs in the always-on `changes` job (no install needed) so a docs-only PR,
// which skips the unit suites, still gets the secret-format scan. Pattern parity with the test is asserted in allowlist.test.mjs.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SECRET_PATTERNS = [
  ['private key block', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----\s*[A-Za-z0-9+\/=]{40,}/],
  ['AWS access key id', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/],
  ['Slack token', /\bxox[baprs]-[0-9A-Za-z-]{20,}/],
  ['live payment key', /\bsk_live_[0-9A-Za-z]{16,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['npm auth token', new RegExp(['_auth', 'Token=(?!\\$\\{)\\S+'].join(''))],
];
export const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|tgz|gz|mp4|mov|svg|pem|bin)$|(^|\/)package-lock\.json$/i;
const SKIP_DIR = /^(node_modules|\.git|dist.*|coverage|playwright-report|test-results|cdk\.out|\.pgdata|\.data|uploads|reports|\.sync|\.agents|\.tmp-wt|\.wt-.*|\.next|\.turbo)$/;

export const secretHits = (name, src) =>
  SECRET_PATTERNS.filter(([, re]) => { const m = src.match(re); return m !== null && !/EXAMPLE|example|xxxx|YOUR/i.test(m[0]); }).map(([label]) => `${name}: ${label}`);

export function walk(root, dir = root, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIR.test(e.name)) walk(root, join(dir, e.name), out); }
    else if (e.isFile() && statSync(join(dir, e.name)).size < 2_000_000) out.push(relative(root, join(dir, e.name)).split(sep).join('/'));
  }
  return out;
}

export function scanTree(root) {
  return walk(root).filter((f) => !BINARY.test(f)).flatMap((f) => { try { return secretHits(f, readFileSync(join(root, f), 'utf8')); } catch { return []; } });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.argv[2] ?? join(fileURLToPath(import.meta.url), '..', '..', '..', '..');
  const hits = scanTree(root);
  if (hits.length) { console.error(`secret-format scan FAILED:\n${hits.join('\n')}`); process.exit(1); }
  console.log('secret-format scan: no known token format in any tracked text file');
}
