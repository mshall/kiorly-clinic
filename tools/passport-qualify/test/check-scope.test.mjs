import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkScope } from '../check-scope.mjs';
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
function fx() {
  const d = mkdtempSync(join(tmpdir(), 'ps08-scope-'));
  mkdirSync(join(d, 'apps/api/src/feature-flags'), { recursive: true });
  cpSync(join(repo, 'apps/api/src/feature-flags/feature-flag-keys.ts'), join(d, 'apps/api/src/feature-flags/feature-flag-keys.ts'));
  cpSync(join(repo, '_docs/kiorly-passport-scale/ps-08'), join(d, '_docs/kiorly-passport-scale/ps-08'), { recursive: true });
  return d;
}
const rf = (d, f) => join(d, '_docs/kiorly-passport-scale/ps-08', f);
test('the real register passes', () => assert.deepEqual(checkScope(repo), []));
test('a group with no entry, no owner or no cost fails', () => {
  const d = fx(); const r = JSON.parse(readFileSync(rf(d, 'scope-register.json'), 'utf8'));
  r.entries = r.entries.filter((e) => e.group !== 'recovery'); r.entries[0].owner = ''; r.entries[1].costEstimate = 'cheap';
  writeFileSync(rf(d, 'scope-register.json'), JSON.stringify(r));
  const e = checkScope(d);
  assert.ok(e.some((x) => x.includes('group recovery: no scope-register entry')));
  assert.ok(e.some((x) => x.includes('owner missing')));
  assert.ok(e.some((x) => x.includes('costEstimate must contain a figure')));
  rmSync(d, { recursive: true });
});
test('an excluded capability in an action or an unregistered switch fails', () => {
  const d = fx(); const a = JSON.parse(readFileSync(rf(d, 'actions.json'), 'utf8'));
  a.actions[0].scope = 'staff may sell patient data to brokers: sell health data'; writeFileSync(rf(d, 'actions.json'), JSON.stringify(a));
  const r = JSON.parse(readFileSync(rf(d, 'scope-register.json'), 'utf8')); r.entries[2].separatelySwitchableBy = 'clinic.no_such_flag'; writeFileSync(rf(d, 'scope-register.json'), JSON.stringify(r));
  const e = checkScope(d);
  assert.ok(e.some((x) => x.includes('excluded capability in action')));
  assert.ok(e.some((x) => x.includes('not in the flag registry')));
  rmSync(d, { recursive: true });
});
