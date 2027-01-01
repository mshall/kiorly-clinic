#!/usr/bin/env node
// Q-879 L1: final-shape guard for the provider-sites edge apply (used by provider-edge-apply.sh).
// Prints: ok | migration | unreadable. Anything but ok makes the wrapper refuse (fail closed).
// Balanced-brace parser for the state and plan blocks: comments removed, quoted strings blanked only for brace counting
// (the earlier lazy regex stopped at the first nested "}" and ignored nesting).
import fs from 'node:fs';
const f = process.argv[2];
if (!f) { console.log('unreadable'); process.exit(0); }
let src;
try { src = fs.readFileSync(f, 'utf8'); } catch { console.log('unreadable'); process.exit(0); }
let clean = '', scan = '';
for (let i = 0; i < src.length; ) {
  const c = src[i], d = src[i + 1];
  if (c === '"') { let j = i + 1; let lit = '"'; while (j < src.length) { if (src[j] === '\\') { lit += src[j] + (src[j + 1] ?? ''); j += 2; continue; } lit += src[j]; if (src[j] === '"') { j++; break; } j++; } clean += lit; scan += '""'; i = j; continue; }
  if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
  if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
  if (c === '/' && d === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
  clean += c; scan += c; i++;
}
const blk = (name) => {
  const m = new RegExp('(^|\\n)\\s*' + name + '\\s*\\{').exec(scan);
  if (!m) return null;
  const s = scan.indexOf('{', m.index); let depth = 0, i = s;
  for (; i < scan.length; i++) { if (scan[i] === '{') depth++; else if (scan[i] === '}') { depth--; if (!depth) break; } }
  return depth === 0 ? scan.slice(s, i + 1) : null;
};
const st = blk('state'), pl = blk('plan');
const enc = /encryption\s*\{/.test(clean), kms = /key_provider\s+"aws_kms"/.test(clean), aes = /method\s+"aes_gcm"/.test(clean);
if (!st || !pl || !enc || !kms || !aes) { console.log('migration'); process.exit(0); }
const fb = /fallback\s*\{/.test(st), un = /method\s+"unencrypted"/.test(clean), enf = /enforced\s*=\s*true/.test(st), penf = /enforced\s*=\s*true/.test(pl);
console.log(!fb && !un && enf && penf ? 'ok' : 'migration');
