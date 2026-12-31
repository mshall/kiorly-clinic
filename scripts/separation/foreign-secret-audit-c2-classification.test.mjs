// AH-C2 pre-H0 classification (ruling-free part): `platform-control-plane` and the two Q-524 per-domain override templates.
// Names only. The 14 legacy secretref references, BUSINESS_PG_PASSWORD and sites.env are deliberately NOT touched here.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { EXIT, loadConfig, runAudit, runWithNegativeControl } from './foreign-secret-audit.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'fsa-c2cls-'));
after(() => rmSync(TMP, { recursive: true, force: true }));
let seq = 0;
const mkRoot = (files) => {
  const d = join(TMP, `r${++seq}`);
  mkdirSync(d, { recursive: true });
  for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); }
  return d;
};

const MKT_TPL = 'infra/tofu/deploy/env/marketplace.per-domain.template';
const PRV_TPL = 'infra/tofu/deploy/env/provider.per-domain.template';
const OVERRIDE = 'infra/tofu/deploy/compose/test/docker-compose.override.yml';
const TPL_BODY = '# names only\nFIELD_ENCRYPTION_KEY=\nKIORLY_CLIENT_KEY=\nKIORLY_CLIENT_SECRET=\n';
const CP_COMPOSE = (extraEnv = '') => `services:\n  platform-control-plane:\n    image: x\n    env_file: [/opt/kx/env/platform.env]\n    environment:\n      PORT: "4030"\n${extraEnv}`;

/** Fixture config built from the SHIPPED config: only the entries under test, so a drop in the shipped file fails these tests. */
const fixtureConfig = (shipped, { withTemplates = true, withControlPlane = true } = {}) => {
  const set = shipped.composeSets.find((s) => s.id === 'kx-test');
  const services = withControlPlane ? { 'platform-control-plane': set.services['platform-control-plane'] } : {};
  return {
    ...shipped,
    composeSets: [{ id: 'kx-test', files: [{ root: 'workspace', path: OVERRIDE }], services }],
    templates: shipped.templates.filter((t) => withTemplates && [MKT_TPL, PRV_TPL].includes(t.path)),
    envFiles: { '/opt/kx/env/platform.env': shipped.envFiles['/opt/kx/env/platform.env'] },
  };
};
const roots = (compose) => ({ clinic: mkRoot({}), marketplace: mkRoot({}), provider: mkRoot({}), backend: mkRoot({}), workspace: mkRoot({ [OVERRIDE]: compose, [MKT_TPL]: TPL_BODY, [PRV_TPL]: TPL_BODY }) });

describe('AH-C2 classification of platform-control-plane and the per-domain templates', () => {
  const shipped = loadConfig();

  test('shipped config: platform-control-plane is owned by platform in kx-test; both templates are listed with their domain owner', () => {
    const set = shipped.composeSets.find((s) => s.id === 'kx-test');
    assert.equal(set.services['platform-control-plane'], 'platform');
    const byPath = Object.fromEntries(shipped.templates.map((t) => [`${t.root}:${t.path}`, t.owner]));
    assert.equal(byPath[`workspace:${MKT_TPL}`], 'marketplace');
    assert.equal(byPath[`workspace:${PRV_TPL}`], 'provider');
  });

  test('with the shipped entries: 0 unlisted manifests, 0 UNKNOWN services, 0 foreign, exit 0 (fixture roots)', () => {
    const r = runAudit({ config: fixtureConfig(shipped), roots: roots(CP_COMPOSE()), discover: true });
    assert.deepEqual(r.coverage.unlistedManifests, []);
    assert.equal(r.coverage.servicesUnknown, 0);
    assert.equal(r.summary.foreign_secrets, 0);
    assert.equal(r.exit, EXIT.OK);
  });

  test('without the template entries the same manifests are UNLISTED (fail closed, exit 2 class), proving the entries do the work', () => {
    const r = runAudit({ config: fixtureConfig(shipped, { withTemplates: false }), roots: roots(CP_COMPOSE()), discover: true });
    assert.deepEqual(r.coverage.unlistedManifests.map((u) => u.path).sort(), [MKT_TPL, PRV_TPL]);
    assert.notEqual(r.exit, EXIT.OK);
  });

  test('without the platform-control-plane entry the service is UNKNOWN (UNMAPPED_SERVICE), never silently own', () => {
    const r = runAudit({ config: fixtureConfig(shipped, { withControlPlane: false }), roots: roots(CP_COMPOSE()), discover: true });
    assert.ok(r.coverage.services.some((s) => s.service === 'platform-control-plane' && s.reasons.includes('UNMAPPED_SERVICE')));
    assert.notEqual(r.exit, EXIT.OK);
  });

  test('NEGATIVE: a genuinely foreign secret in platform-control-plane is still reported and exits 1', () => {
    const foreign = '      DATABASE_URL: postgresql://kiorly_marketplace_runtime:${MKT_PW}@h:5432/kiorly_marketplace\n';
    const r = runAudit({ config: fixtureConfig(shipped), roots: roots(CP_COMPOSE(foreign)), discover: true });
    assert.ok(r.summary.foreign_secrets >= 1);
    assert.ok(r.findings.some((f) => f.service === 'platform-control-plane' && f.name === 'DATABASE_URL' && f.how === 'database'));
    assert.equal(r.exit, EXIT.FOREIGN);
  });

  test('NEGATIVE: a foreign database URL in a classified per-domain template is still reported', () => {
    const rs = roots(CP_COMPOSE());
    const bad = mkRoot({ [OVERRIDE]: CP_COMPOSE(), [MKT_TPL]: `${TPL_BODY}DATABASE_URL=postgresql://kiorly_provider_runtime:changeme@h/kiorly_provider\n`, [PRV_TPL]: TPL_BODY });
    const r = runAudit({ config: fixtureConfig(shipped), roots: { ...rs, workspace: bad }, discover: true });
    assert.equal(r.summary.foreign_secrets, 1);
    assert.equal(r.exit, EXIT.FOREIGN);
  });

  test('negative control still fires with the shipped entries', () => {
    const ctl = runWithNegativeControl({ config: fixtureConfig(shipped), roots: roots(CP_COMPOSE()) });
    assert.equal(ctl.negativeControl.fired, true);
    assert.equal(ctl.exit, EXIT.FOREIGN);
  });

  test('scope guard: the 14 legacy secretref references stay unmapped and BUSINESS_PG_PASSWORD stays owned by infra', () => {
    assert.deepEqual(Object.keys(shipped.secretrefProducts).sort(), ['clinic', 'marketplace', 'platform', 'provider']);
    assert.equal(shipped.secretOwners.BUSINESS_PG_PASSWORD, 'infra');
    assert.equal(shipped.sharedSecrets.some((s) => s.name === 'BUSINESS_PG_PASSWORD'), false);
    assert.equal(shipped.envFiles['/opt/kx/env/sites.env'].owner, 'sites');
  });
});
