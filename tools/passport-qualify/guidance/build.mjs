#!/usr/bin/env node
// Writes _docs/kiorly-passport-scale/ps-08/guidance/<group>.<locale>.md from guides.mjs. Run: node tools/passport-qualify/guidance/build.mjs [--check]
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GUIDES, render } from './guides.mjs';
const out = resolve(dirname(fileURLToPath(import.meta.url)), '../../../_docs/kiorly-passport-scale/ps-08/guidance');
const check = process.argv.includes('--check');
let drift = 0;
mkdirSync(out, { recursive: true });
for (const g of Object.keys(GUIDES)) for (const l of ['ar', 'en', 'fr', 'es']) {
  const f = resolve(out, `${g}.${l}.md`); const t = render(g, l);
  if (check) { if (!existsSync(f) || readFileSync(f, 'utf8') !== t) { drift += 1; console.error(`drift: ${f}`); } } else writeFileSync(f, t);
}
if (check && drift) process.exit(1);
console.log(check ? 'guidance up to date' : `wrote ${Object.keys(GUIDES).length * 4} guides`);
