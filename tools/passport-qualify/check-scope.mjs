#!/usr/bin/env node
// Scope discipline gate (Part A section 29 + final procedure item 5 "maintenance gate"). Fails when:
//  - an action guidance group in actions.json has no scope-register entry, or an entry lacks owner, outcome, cost estimate, support path
//  - an entry claims to be separately switchable by a flag that is not in the flag registry
//  - an excluded capability appears in an active action id, its justification/scope text, a register entry, or a Passport flag key/description
// Usage: node tools/passport-qualify/check-scope.mjs [--root <repo>]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf('--root');
const root = resolve(i > 0 ? process.argv[i + 1] : resolve(here, '../..'));
const dir = join(root, '_docs/kiorly-passport-scale/ps-08');

export function checkScope(rootDir = root) {
  const d = join(rootDir, '_docs/kiorly-passport-scale/ps-08');
  const errors = [];
  const reg = JSON.parse(readFileSync(join(d, 'scope-register.json'), 'utf8'));
  const actions = JSON.parse(readFileSync(join(d, 'actions.json'), 'utf8')).actions;
  const dd = join(d, 'actions.d');
  if (existsSync(dd)) for (const f of readdirSync(dd).filter((x) => x.endsWith('.json'))) { const part = JSON.parse(readFileSync(join(dd, f), 'utf8')); if (existsSync(join(rootDir, 'apps/api/src', part.module))) actions.push(...part.actions); }
  const flagsFile = join(rootDir, 'apps/api/src/feature-flags/feature-flag-keys.ts');
  const flagsText = existsSync(flagsFile) ? readFileSync(flagsFile, 'utf8') : '';
  const byGroup = new Map(reg.entries.map((e) => [e.group, e]));
  for (const g of new Set(actions.map((a) => a.guidance))) if (!byGroup.has(g)) errors.push(`group ${g}: no scope-register entry (owner, outcome, cost estimate, support path required)`);
  for (const e of reg.entries) {
    for (const f of ['owner', 'userOutcome', 'costEstimate', 'supportPath']) if (!e[f] || String(e[f]).trim().length < 5) errors.push(`group ${e.group}: ${f} missing`);
    if (!/\d/.test(e.costEstimate ?? '') && !/~?0 /.test(e.costEstimate ?? '')) errors.push(`group ${e.group}: costEstimate must contain a figure`);
    if (e.optionalCommercialModule && !e.separatelySwitchableBy) errors.push(`group ${e.group}: optional commercial module must name its switch`);
    const ownerModulePresent = e.owner !== 'ps-04' || existsSync(join(rootDir, 'apps/api/src/passport-consent'));
    if (e.separatelySwitchableBy && ownerModulePresent && !flagsText.includes(`"${e.separatelySwitchableBy}"`)) errors.push(`group ${e.group}: switch ${e.separatelySwitchableBy} is not in the flag registry`);
  }
  const bad = reg.excludedPatterns.map((p) => new RegExp(p, 'i'));
  const scan = (label, text) => { for (const re of bad) if (re.test(text)) errors.push(`excluded capability in ${label}: matches /${re.source}/`); };
  for (const a of actions) scan(`action ${a.id}`, [a.id, a.scope, a.justification, a.flag].filter(Boolean).join(' '));
  for (const e of reg.entries) scan(`register ${e.group}`, [e.userOutcome, e.audience].join(' '));
  for (const line of flagsText.split('\n').filter((l) => /passport|marketplace|discovery/i.test(l))) scan('flag registry line', line.slice(0, 400));
  return errors;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const errors = checkScope(root);
  if (errors.length) { console.error(`scope gate FAILED (${errors.length})`); for (const e of errors) console.error('  - ' + e); process.exit(1); }
  console.log('scope gate OK: every action group has owner, outcome, cost estimate, support path, and no excluded capability is present');
}
