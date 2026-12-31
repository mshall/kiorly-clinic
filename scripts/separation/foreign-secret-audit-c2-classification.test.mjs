// AH-C2 pre-H0 classification (ruling-free part): `platform-control-plane` and the two Q-524 per-domain override templates.
// Names only. The 14 legacy secretref references, BUSINESS_PG_PASSWORD and sites.env are deliberately NOT touched here.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { EXIT, loadConfig, runAudit, runWithNegativeControl, validateConfig } from './foreign-secret-audit.mjs';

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
const TPL_BODY = '# names only, one per line (the real per-domain format: bare names, no `=`)\nFIELD_ENCRYPTION_KEY\nFIELD_ENCRYPTION_KEY_PREVIOUS\nKIORLY_CLIENT_KEY\nKIORLY_CLIENT_SECRET\n';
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

  const withTpl = (body) => ({ ...roots(CP_COMPOSE()), workspace: mkRoot({ [OVERRIDE]: CP_COMPOSE(), [MKT_TPL]: body, [PRV_TPL]: TPL_BODY }) });
  const audit = (rs, cfg = fixtureConfig(shipped)) => runAudit({ config: cfg, roots: rs, discover: true });
  const tplSvc = (r, id) => r.coverage.services.find((s) => s.service === id);

  test('POSITIVE: the real-shaped bare-name lists are PARSED with real references and no finding', () => {
    const r = audit(roots(CP_COMPOSE()));
    for (const id of ['workspace-marketplace-per-domain-template', 'workspace-provider-per-domain-template']) {
      const s = tplSvc(r, id);
      assert.equal(s.status, 'PARSED');
      assert.equal(s.references, 4);
      const ps = r.perService.find((x) => x.service === id);
      assert.equal(ps.foreign_secrets + ps.unclassified + ps.shared_allowlisted, 0);
    }
  });

  test('NEGATIVE: a bare BUSINESS_PG_PASSWORD line in a per-domain template is a foreign secret (owner infra)', () => {
    const r = audit(withTpl(`${TPL_BODY}BUSINESS_PG_PASSWORD\n`));
    assert.equal(r.summary.foreign_secrets, 1);
    assert.ok(r.findings.some((f) => f.name === 'BUSINESS_PG_PASSWORD' && f.kind === 'foreign_secret' && f.refOwner === 'infra'));
    assert.equal(r.exit, EXIT.FOREIGN);
  });

  test('NEGATIVE: a bare DATABASE_URL line (name outside the entry allowed names) is a foreign secret', () => {
    const r = audit(withTpl(`${TPL_BODY}DATABASE_URL\n`));
    assert.equal(r.summary.foreign_secrets, 1);
    assert.ok(r.findings.some((f) => f.name === 'DATABASE_URL' && f.how === 'template_name_not_allowed'));
    assert.equal(r.exit, EXIT.FOREIGN);
  });

  test('NEGATIVE: a NAME=value line or any other unparsable non-comment line makes the template UNKNOWN (fail closed), value never echoed', () => {
    for (const bad of ['FIELD_ENCRYPTION_KEY=supersecretvalue\n', 'some prose line\n', 'A B\n']) {
      const r = audit(withTpl(`${TPL_BODY}${bad}`));
      const s = tplSvc(r, 'workspace-marketplace-per-domain-template');
      assert.equal(s.status, 'UNKNOWN');
      assert.ok(s.reasons[0].startsWith('UNPARSABLE_LINE:'));
      assert.equal(JSON.stringify(r).includes('supersecretvalue'), false);
      assert.notEqual(r.exit, EXIT.OK);
    }
  });

  test('NEGATIVE: a listed template with non-comment lines but 0 parsed names is UNKNOWN (tool-level rule, also without bareNames)', () => {
    const cfg = fixtureConfig(shipped);
    cfg.templates = cfg.templates.map((t) => { const { bareNames, ...rest } = t; return rest; });
    const r = audit(withTpl('# header\nnot-a-name-line !!\n'), cfg);
    const s = tplSvc(r, 'workspace-marketplace-per-domain-template');
    assert.equal(s.status, 'UNKNOWN');
    assert.ok(s.reasons[0].startsWith('NO_NAMES_PARSED:'));
    assert.notEqual(r.exit, EXIT.OK);
  });

  test('NEGATIVE: a comment-only or empty bare template is UNKNOWN (no names parsed), never silently clean', () => {
    for (const body of ['# only a comment\n', '']) {
      const s = tplSvc(audit(withTpl(body)), 'workspace-marketplace-per-domain-template');
      assert.equal(s.status, 'UNKNOWN');
      assert.ok(s.reasons[0].startsWith('NO_NAMES_PARSED:'));
    }
  });

  test('NEGATIVE (L1): swapped template owners are detected (each name is judged against its own domain)', () => {
    const cfg = fixtureConfig(shipped);
    cfg.templates = cfg.templates.map((t) => ({ ...t, owner: t.owner === 'marketplace' ? 'provider' : 'marketplace' }));
    const r = audit(roots(CP_COMPOSE()), cfg);
    assert.equal(r.summary.foreign_secrets, 8);
    assert.equal(r.exit, EXIT.FOREIGN);
  });

  test('config: bareNames may not list a shared-group secret and must be a non-empty owner map', () => {
    const shared = shipped.sharedSecrets[0].name;
    const mk = (bareNames) => ({ ...fixtureConfig(shipped), templates: fixtureConfig(shipped).templates.map((t) => ({ ...t, bareNames })) });
    assert.throws(() => validateConfig(mk({ [shared]: 'marketplace' })), /shared-group/);
    assert.throws(() => validateConfig(mk({})), /non-empty/);
    assert.throws(() => validateConfig(mk({ X_KEY: 'nobody' })), /unknown owner/);
  });

  test('shipped per-domain templates declare exactly the four per-domain names for their own domain', () => {
    for (const t of shipped.templates.filter((x) => [MKT_TPL, PRV_TPL].includes(x.path))) {
      assert.deepEqual(Object.keys(t.bareNames).sort(), ['FIELD_ENCRYPTION_KEY', 'FIELD_ENCRYPTION_KEY_PREVIOUS', 'KIORLY_CLIENT_KEY', 'KIORLY_CLIENT_SECRET']);
      assert.ok(Object.values(t.bareNames).every((o) => o === t.owner));
    }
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
