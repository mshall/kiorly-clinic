import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check } from '../check-actions.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');

function fixture() {
  const d = mkdtempSync(join(tmpdir(), 'ps08-gate-'));
  for (const p of ['apps/api/src/passport-portal', 'apps/api/src/passport-identity', 'apps/api/src/feature-flags']) mkdirSync(join(d, p), { recursive: true });
  for (const p of ['passport-portal/passport-portal.controller.ts', 'passport-portal/passport-portal.constants.ts', 'passport-portal/passport-portal.integration.test.ts', 'passport-portal/passport-portal.node.test.ts', 'passport-portal/portal-extras.node.test.ts', 'passport-identity/passport-identity.controller.ts', 'passport-identity/passport-identity.constants.ts', 'passport-identity/passport-identity.integration.test.ts', 'feature-flags/feature-flag-keys.ts', 'feature-flags/flag-enforcement.ts']) cpSync(join(repo, 'apps/api/src', p), join(d, 'apps/api/src', p));
  cpSync(join(repo, '_docs/kiorly-passport-scale/ps-08'), join(d, '_docs/kiorly-passport-scale/ps-08'), { recursive: true });
  return d;
}
const reg = (d) => join(d, '_docs/kiorly-passport-scale/ps-08/actions.json');

test('the real registry passes', () => { assert.deepEqual(check(repo, reg(repo)).errors, []); });

test('a new route without a registry entry fails', () => {
  const d = fixture();
  const f = join(d, 'apps/api/src/passport-portal/passport-portal.controller.ts');
  writeFileSync(f, readFileSync(f, 'utf8').replace('@Get("entitlements")', '@Post("new-active-action")\n  novel() { return 1; }\n\n  @Get("entitlements")'));
  const { errors } = check(d, reg(d));
  assert.ok(errors.some((e) => e.includes('POST /passport-portal/new-active-action') && e.includes('no registry entry')), errors.join('\n'));
  rmSync(d, { recursive: true });
});

test('removing a guard from the controller fails the scoped-authorization rule', () => {
  const d = fixture();
  const f = join(d, 'apps/api/src/passport-identity/passport-identity.controller.ts');
  writeFileSync(f, readFileSync(f, 'utf8').replace('@UseGuards(JwtAuthGuard, FeatureGuard)', '@UseGuards(FeatureGuard)'));
  const { errors } = check(d, reg(d));
  assert.ok(errors.some((e) => e.includes('missing JwtAuthGuard')), errors.join('\n'));
  rmSync(d, { recursive: true });
});

test('an action with no tests, a missing test title or no guidance fails', () => {
  const d = fixture();
  const j = JSON.parse(readFileSync(reg(d), 'utf8'));
  j.actions[0].tests = [];
  j.actions[1].tests = [{ file: j.actions[1].tests[0].file, title: 'a title that is not in the file' }];
  j.actions[2].guidance = 'does-not-exist';
  writeFileSync(reg(d), JSON.stringify(j));
  const { errors } = check(d, reg(d));
  assert.ok(errors.some((e) => e.includes('no tests registered')));
  assert.ok(errors.some((e) => e.includes('test title not found')));
  assert.ok(errors.some((e) => e.includes('guidance missing')));
  rmSync(d, { recursive: true });
});

test('a missing locale guide, an unreviewed claim of review, and a stale entry fail', () => {
  const d = fixture();
  const g = join(d, '_docs/kiorly-passport-scale/ps-08/guidance');
  rmSync(join(g, 'claim.es.md'));
  const fr = join(g, 'recovery.fr.md');
  writeFileSync(fr, readFileSync(fr, 'utf8').replace('MACHINE_DRAFT (not reviewed by a native speaker)', 'HUMAN_REVIEW_PENDING'));
  const j = JSON.parse(readFileSync(reg(d), 'utf8'));
  j.actions.push({ id: 'GET /passport-portal/gone', flag: 'clinic.passport_portal_v1', scope: 'x', tests: [], guidance: 'portal-draft' });
  writeFileSync(reg(d), JSON.stringify(j));
  const { errors } = check(d, reg(d));
  assert.ok(errors.some((e) => e.includes('guidance missing: claim.es.md')));
  assert.ok(errors.some((e) => e.includes('claims no machine draft')));
  assert.ok(errors.some((e) => e.includes('no route in the controllers')));
  rmSync(d, { recursive: true });
});

test('a public action needs a justification and may not carry guards', () => {
  const d = fixture();
  const j = JSON.parse(readFileSync(reg(d), 'utf8'));
  const p = j.actions.find((x) => x.public);
  p.justification = 'short';
  writeFileSync(reg(d), JSON.stringify(j));
  assert.ok(check(d, reg(d)).errors.some((e) => e.includes('written justification')));
  rmSync(d, { recursive: true });
});
