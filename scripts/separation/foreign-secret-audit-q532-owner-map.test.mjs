import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { canonical, loadConfig, validateConfig, runAudit, AuditError } from './foreign-secret-audit.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'fsa-q532-'));
after(() => rmSync(TMP, { recursive: true, force: true }));
let seq = 0;
const mkRoot = (files) => {
  const d = join(TMP, `r${++seq}`);
  mkdirSync(d, { recursive: true });
  for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); }
  return d;
};

// Verbatim 14 unclassified names of Q-372 (C2_FOREIGN_SECRET_CLASSIFICATION_2026-12-28.md section 3 / Q-372 ANSWER section 3).
const FOURTEEN_NAMES = [
  'DB_SECRET_ARN',
  'FIELD_ENCRYPTION_KEY',
  'GROWTH_LINK_TOKEN_SECRET',
  'LINK_TOUCH_SIGNING_SECRET',
  'KIORLY_WEBHOOK_SECRET',
  'KIORLY_CLIENT_KEY',
  'KIORLY_CLIENT_SECRET',
  'KIORLY_RECORD_SHARE_HMAC_SECRET',
  'PARTNER_LEAD_SIGNING_SECRET',
  'PAYMENT_FINGERPRINT_PEPPER',
  'PAY_LINK_SECRET',
  'PSP_FAKE_WEBHOOK_SECRET',
  'RX_VERIFY_HMAC_SECRET',
  'WHATSAPP_WEBHOOK_SECRET',
];

// Single target owners per R1 section 4 map, R5(b)-(d) and R6 (clinic as issuer). FIELD_ENCRYPTION_KEY is per-domain only (R1/R2).
const TARGET_OWNERS = {
  DB_SECRET_ARN: 'platform',
  GROWTH_LINK_TOKEN_SECRET: 'marketplace',
  LINK_TOUCH_SIGNING_SECRET: 'marketplace',
  KIORLY_WEBHOOK_SECRET: 'marketplace',
  KIORLY_CLIENT_KEY: 'clinic',
  KIORLY_CLIENT_SECRET: 'clinic',
  KIORLY_RECORD_SHARE_HMAC_SECRET: 'marketplace',
  PARTNER_LEAD_SIGNING_SECRET: 'marketplace',
  PAYMENT_FINGERPRINT_PEPPER: 'platform',
  PAY_LINK_SECRET: 'platform',
  RX_VERIFY_HMAC_SECRET: 'marketplace',
  WHATSAPP_WEBHOOK_SECRET: 'marketplace',
};

const R2_DOMAIN_SET = ['clinic', 'marketplace', 'platform', 'provider'];

// Exact R3/R4/R5 sharedSecrets additions (six names), compared as sorted owner lists.
const EXPECTED_SHARED = {
  KIORLY_RECORD_SHARE_HMAC_SECRET: ['clinic', 'marketplace', 'provider'],
  KIORLY_WEBHOOK_SECRET: ['clinic', 'marketplace', 'provider'],
  LINK_TOUCH_SIGNING_SECRET: ['clinic', 'marketplace'],
  PARTNER_LEAD_SIGNING_SECRET: ['clinic', 'marketplace'],
  PAY_LINK_SECRET: ['clinic', 'platform'],
  RX_VERIFY_HMAC_SECRET: ['clinic', 'marketplace', 'pharmacy'],
};

const NOT_SHARED = [
  'FIELD_ENCRYPTION_KEY',
  'KIORLY_CLIENT_KEY',
  'KIORLY_CLIENT_SECRET',
  'WHATSAPP_WEBHOOK_SECRET',
  'GROWTH_LINK_TOKEN_SECRET',
  'DB_SECRET_ARN',
  'PAYMENT_FINGERPRINT_PEPPER',
  'PSP_FAKE_WEBHOOK_SECRET',
  'KIORLY_LEAD_SIGNING_SECRET',
];

const PER_SERVICE_ENV_FILES = [
  ['/opt/kx/env/platform.env', 'platform'],
  ['/opt/kx/env/marketplace.env', 'marketplace'],
  ['/opt/kx/env/provider.env', 'provider'],
];

const legacyProductName = () => `${[107, 105, 111, 114, 101, 120].map((c) => String.fromCharCode(c)).join('')}-platform`;

function checkQ532(cfg) {
  const errors = [];
  for (const [name, owner] of Object.entries(TARGET_OWNERS)) {
    if (cfg.secretOwners?.[name] !== owner) errors.push(`secretOwners.${name}`);
  }
  if ('FIELD_ENCRYPTION_KEY' in (cfg.secretOwners ?? {})) errors.push('FIELD_ENCRYPTION_KEY must be per-domain, not a single secretOwners owner');
  if ('PSP_FAKE_WEBHOOK_SECRET' in (cfg.secretOwners ?? {})) errors.push('PSP_FAKE_WEBHOOK_SECRET must be per caller/domain, not a single secretOwners owner');
  if (cfg.secretOwners?.KIORLY_LEAD_SIGNING_SECRET !== 'clinic') errors.push('secretOwners.KIORLY_LEAD_SIGNING_SECRET');

  for (const [path, domain] of PER_SERVICE_ENV_FILES) {
    const e = cfg.envFiles?.[path];
    if (!e || e.owner !== domain) { errors.push(`envFiles.${path}.owner`); continue; }
    for (const n of ['FIELD_ENCRYPTION_KEY', 'KIORLY_CLIENT_KEY', 'KIORLY_CLIENT_SECRET']) {
      if (e.perDomainOwners?.[n] !== domain) errors.push(`envFiles.${path}.perDomainOwners.${n}`);
    }
  }
  if (!cfg.envFiles?.['/opt/kx/env/provider.env']?.names || !cfg.envFiles?.['/opt/kx/env/marketplace.env']?.names) errors.push('envFiles per-service names sources');
  if (cfg.envFiles?.['/opt/kx/env/platform.env']?.perDomainOwners?.PSP_FAKE_WEBHOOK_SECRET !== 'platform') errors.push('envFiles./opt/kx/env/platform.env.perDomainOwners.PSP_FAKE_WEBHOOK_SECRET');
  for (const e of Object.values(cfg.envFiles ?? {})) {
    for (const o of Object.values(e.perDomainOwners ?? {})) if (!R2_DOMAIN_SET.includes(o)) errors.push(`perDomainOwners non-R2 domain ${o}`);
  }

  const sh = new Map((cfg.sharedSecrets ?? []).map((s) => [s.name, s]));
  for (const [name, owners] of Object.entries(EXPECTED_SHARED)) {
    const s = sh.get(name);
    if (!s || [...s.owners].sort().join(',') !== [...owners].sort().join(',')) errors.push(`sharedSecrets.${name}`);
  }
  if (!sh.get('PARTNER_LEAD_SIGNING_SECRET')?.aliases?.includes('KIORLY_LEAD_SIGNING_SECRET')) errors.push('PARTNER_LEAD_SIGNING_SECRET alias KIORLY_LEAD_SIGNING_SECRET');
  if (!sh.has('SEPARATION_PORT_SECRET')) errors.push('SEPARATION_PORT_SECRET removed');
  for (const n of NOT_SHARED) if (sh.has(n)) errors.push(`unruled sharedSecrets.${n}`);

  for (const d of ['clinic', 'marketplace', 'provider', 'platform']) {
    if (cfg.secretrefProducts?.[d] !== d) errors.push(`secretrefProducts.${d}`);
  }
  if (legacyProductName() in (cfg.secretrefProducts ?? {})) errors.push('legacy shared secret product must not be mapped');
  return { ok: errors.length === 0, errors };
}

const clone = (v) => JSON.parse(JSON.stringify(v));

describe('Q-532 shipped owner-map config per R1 to R7 (names only)', () => {
  test('R1: 14-name set is exact and every name maps to its target owner or per-domain env annotation', () => {
    assert.equal(FOURTEEN_NAMES.length, 14);
    assert.equal(new Set(FOURTEEN_NAMES).size, 14);
    assert.deepEqual(Object.keys(TARGET_OWNERS).sort().concat(['FIELD_ENCRYPTION_KEY', 'PSP_FAKE_WEBHOOK_SECRET']).sort(), [...FOURTEEN_NAMES].sort());
    const cfg = loadConfig();
    for (const [name, owner] of Object.entries(TARGET_OWNERS)) assert.equal(cfg.secretOwners[name], owner, `secretOwners.${name}`);
    assert.equal('FIELD_ENCRYPTION_KEY' in cfg.secretOwners, false);
    assert.equal('PSP_FAKE_WEBHOOK_SECRET' in cfg.secretOwners, false);
    assert.deepEqual(checkQ532(cfg).errors, []);
  });

  test('R3/R4/R5: sharedSecrets additions match exact ruled owner groups, alias recorded, per-domain names absent', () => {
    const cfg = loadConfig();
    const sh = new Map(cfg.sharedSecrets.map((s) => [s.name, s]));
    assert.equal(cfg.sharedSecrets.length, 1 + Object.keys(EXPECTED_SHARED).length);
    for (const [name, owners] of Object.entries(EXPECTED_SHARED)) {
      assert.ok(sh.has(name), `missing sharedSecrets entry ${name}`);
      assert.deepEqual([...sh.get(name).owners].sort(), [...owners].sort(), `owners of ${name}`);
      assert.equal(typeof sh.get(name).reason, 'string');
      assert.ok(sh.get(name).reason.length > 0);
    }
    assert.ok(sh.get('PARTNER_LEAD_SIGNING_SECRET').aliases?.includes('KIORLY_LEAD_SIGNING_SECRET'));
    assert.ok(sh.has('SEPARATION_PORT_SECRET'));
    for (const n of NOT_SHARED) assert.equal(sh.has(n), false, `${n} must not be in sharedSecrets`);
    assert.ok(!sh.get('RX_VERIFY_HMAC_SECRET').owners.includes('provider'), 'Provider keeps eRx dependency via ownedSecrets, not sharedSecrets');
  });

  test('R1/R2/R6/R7: per-service envFiles entries carry per-domain owner annotations and names-only template sources', () => {
    const cfg = loadConfig();
    const expected = {
      '/opt/kx/env/platform.env': { root: 'marketplace', path: 'apps/api/env/platform.env.template' },
      '/opt/kx/env/marketplace.env': { root: 'workspace', path: 'infra/tofu/deploy/env/marketplace.env.template' },
      '/opt/kx/env/provider.env': { root: 'workspace', path: 'infra/tofu/deploy/env/provider.env.template' },
    };
    const expectedDomains = {
      '/opt/kx/env/platform.env': { FIELD_ENCRYPTION_KEY: 'platform', KIORLY_CLIENT_KEY: 'platform', KIORLY_CLIENT_SECRET: 'platform', PSP_FAKE_WEBHOOK_SECRET: 'platform' },
      '/opt/kx/env/marketplace.env': { FIELD_ENCRYPTION_KEY: 'marketplace', KIORLY_CLIENT_KEY: 'marketplace', KIORLY_CLIENT_SECRET: 'marketplace' },
      '/opt/kx/env/provider.env': { FIELD_ENCRYPTION_KEY: 'provider', KIORLY_CLIENT_KEY: 'provider', KIORLY_CLIENT_SECRET: 'provider' },
    };
    for (const [path, domain] of PER_SERVICE_ENV_FILES) {
      const e = cfg.envFiles[path];
      assert.ok(e, `missing envFiles ${path}`);
      assert.equal(e.owner, domain);
      assert.deepEqual(e.names, expected[path]);
      assert.deepEqual(e.perDomainOwners, expectedDomains[path]);
    }
    const tpl = cfg.templates.find((t) => t.id === 'marketplace-api-kx-test-env-template');
    assert.deepEqual(tpl.perDomainOwners, { PSP_FAKE_WEBHOOK_SECRET: 'marketplace' }, 'PSP_FAKE_WEBHOOK_SECRET is classified per caller/domain on the marketplace template');
  });

  test('R1: domain-owned secret products map to domain owners and the legacy shared product stays unmapped', () => {
    const cfg = loadConfig();
    assert.deepEqual(cfg.secretrefProducts, { clinic: 'clinic', marketplace: 'marketplace', provider: 'provider', platform: 'platform' });
    assert.equal(legacyProductName() in cfg.secretrefProducts, false);
  });
});

describe('Q-532 validator and audit enforcement of new annotations (offline fixtures)', () => {
  const BASE = () => ({
    schemaVersion: 1,
    owners: ['clinic', 'marketplace', 'provider', 'platform', 'pharmacy'],
    roots: { r: 'fixture' },
    databases: { db_a: 'clinic' },
    roles: [],
    secretrefProducts: { marketplace: 'marketplace', platform: 'platform' },
    secretOwners: { FIELD_ENCRYPTION_KEY: 'clinic' },
    sharedSecrets: [],
    envFiles: {},
    composeSets: [],
    templates: [],
    ignore: [],
  });
  const composeCfg = (files, envFiles = {}) => ({
    ...BASE(),
    envFiles,
    composeSets: [{ id: 's1', files: [{ root: 'r', path: 'docker-compose.yml' }], services: { 'svc-a': 'marketplace' } }],
  });

  test('validateConfig validates perDomainOwners env names and owner tokens additively', () => {
    const ok = BASE();
    ok.envFiles['/opt/kx/env/m.env'] = { owner: 'marketplace', perDomainOwners: { FIELD_ENCRYPTION_KEY: 'marketplace' } };
    assert.doesNotThrow(() => validateConfig(ok));
    const badOwner = clone(ok);
    badOwner.envFiles['/opt/kx/env/m.env'].perDomainOwners.FIELD_ENCRYPTION_KEY = 'not-an-owner';
    assert.throws(() => validateConfig(badOwner), AuditError);
    const badName = clone(ok);
    delete badName.envFiles['/opt/kx/env/m.env'];
    badName.envFiles['/opt/kx/env/m.env'] = { owner: 'marketplace', perDomainOwners: { 'bad-name': 'marketplace' } };
    assert.throws(() => validateConfig(badName), AuditError);
    const badShape = clone(ok);
    badShape.envFiles['/opt/kx/env/m.env'].perDomainOwners = ['FIELD_ENCRYPTION_KEY'];
    assert.throws(() => validateConfig(badShape), AuditError);
  });

  test('judgeService enforces perDomainOwners annotations: matching domain passes, wrong domain is foreign', () => {
    const files = { 'docker-compose.yml': 'services:\n  svc-a:\n    env_file: [/opt/kx/env/m.env]\n', 'm.env.template': 'FIELD_ENCRYPTION_KEY=\nOTHER_TOKEN=\n' };
    const cfg = composeCfg(files, {
      '/opt/kx/env/m.env': {
        owner: 'marketplace',
        names: { root: 'r', path: 'm.env.template' },
        perDomainOwners: { FIELD_ENCRYPTION_KEY: 'marketplace' },
      },
    });
    const root = mkRoot(files);
    const good = runAudit({ config: cfg, roots: { r: root } });
    assert.equal(good.summary.foreign_secrets, 0);
    const bad = clone(cfg);
    bad.envFiles['/opt/kx/env/m.env'].perDomainOwners.FIELD_ENCRYPTION_KEY = 'platform';
    const badRun = runAudit({ config: bad, roots: { r: root } });
    assert.equal(badRun.summary.foreign_secrets, 1);
    assert.ok(badRun.findings.some((f) => f.kind === 'foreign_secret' && f.name === 'FIELD_ENCRYPTION_KEY' && f.serviceOwner === 'marketplace' && f.refOwner === 'platform'));
  });

  test('template perDomainOwners (Q-1063 20261231T1946Z item 2): validates, and overriding one name on a template passes only for the annotated domain', () => {
    const tplCfg = () => ({
      ...BASE(),
      templates: [{ id: 'tpl', root: 'r', path: 't.env.template', owner: 'marketplace', perDomainOwners: { PSP_FAKE_WEBHOOK_SECRET: 'marketplace' } }],
    });
    assert.doesNotThrow(() => validateConfig(tplCfg()));
    const badOwner = tplCfg(); badOwner.templates[0].perDomainOwners.PSP_FAKE_WEBHOOK_SECRET = 'not-an-owner';
    assert.throws(() => validateConfig(badOwner), AuditError);
    const badShape = tplCfg(); badShape.templates[0].perDomainOwners = ['PSP_FAKE_WEBHOOK_SECRET'];
    assert.throws(() => validateConfig(badShape), AuditError);
    const files = { 't.env.template': 'PSP_FAKE_WEBHOOK_SECRET=secretref:/platform/test/psp-fake-webhook-secret\n' };
    const root = mkRoot(files);
    const good = runAudit({ config: tplCfg(), roots: { r: root } });
    assert.equal(good.summary.foreign_secrets, 0, 'the annotated per-caller name passes for the marketplace-owned template');
  });

  test('template perDomainOwners: the override covers only the annotated name; another platform-owned name stays foreign', () => {
    const cfg = {
      ...BASE(),
      templates: [{ id: 'tpl', root: 'r', path: 't.env.template', owner: 'marketplace', perDomainOwners: { PSP_FAKE_WEBHOOK_SECRET: 'marketplace' } }],
    };
    const root = mkRoot({ 't.env.template': 'PSP_FAKE_WEBHOOK_SECRET=secretref:/platform/test/psp\nPAY_LINK_SECRET=secretref:/platform/test/pay\n' });
    const r = runAudit({ config: cfg, roots: { r: root } });
    assert.equal(r.summary.foreign_secrets, 1, 'only the unannotated name stays foreign');
    assert.deepEqual(r.findings.filter((f) => f.kind === 'foreign_secret').map((f) => f.name), ['PAY_LINK_SECRET']);
    const wrong = { ...cfg, templates: [{ ...cfg.templates[0], perDomainOwners: { PSP_FAKE_WEBHOOK_SECRET: 'provider' } }] };
    const r2 = runAudit({ config: wrong, roots: { r: root } });
    assert.equal(r2.summary.foreign_secrets, 2, 'a wrong per-caller annotation is foreign too');
  });

  test('sharedSecrets aliases are validated and matched as documented pairs for the alias env name', () => {
    const bad = BASE();
    bad.sharedSecrets = [{ name: 'PARTNER_LEAD_SIGNING_SECRET', owners: ['clinic', 'marketplace'], aliases: ['bad alias!'], reason: 'pair' }];
    assert.throws(() => validateConfig(bad), AuditError);

    const cfg = BASE();
    cfg.secretOwners = { PARTNER_LEAD_SIGNING_SECRET: 'marketplace', KIORLY_LEAD_SIGNING_SECRET: 'clinic' };
    cfg.sharedSecrets = [{ name: 'PARTNER_LEAD_SIGNING_SECRET', owners: ['clinic', 'marketplace'], aliases: ['KIORLY_LEAD_SIGNING_SECRET'], reason: 'R5(a) clinic+marketplace pair with alias' }];
    cfg.composeSets = [{ id: 's1', files: [{ root: 'r', path: 'docker-compose.yml' }], services: { 'svc-mp': 'marketplace', 'svc-cl': 'clinic' } }];
    const files = { 'docker-compose.yml': 'services:\n  svc-mp:\n    environment: { P: "${KIORLY_LEAD_SIGNING_SECRET}" }\n  svc-cl:\n    environment: { P: "${PARTNER_LEAD_SIGNING_SECRET}" }\n' };
    const r = runAudit({ config: cfg, roots: { r: mkRoot(files) } });
    assert.equal(r.summary.foreign_secrets, 0);
    assert.ok(r.summary.shared_allowlisted >= 1);
  });

  test('runAudit resolves domain-owned secretref products without hiding cross-service or legacy-product references', () => {
    const cfg = composeCfg({}, {});
    cfg.composeSets[0].services = { 'svc-a': 'marketplace' };
    const files = { 'docker-compose.yml': [
      'services:',
      '  svc-a:',
      '    environment:',
      '      OWN_TOKEN: secretref:/marketplace/t/own',
      '      FOREIGN_TOKEN: secretref:/platform/t/foreign',
      '      LEGACY_TOKEN: secretref:/' + legacyProductName() + '/t/legacy',
      '',
    ].join('\n') };
    const r = runAudit({ config: cfg, roots: { r: mkRoot(files) } });
    assert.equal(r.summary.foreign_secrets, 1);
    assert.equal(r.summary.unclassified_references, 1);
    assert.ok(r.findings.some((f) => f.kind === 'foreign_secret' && f.name === 'FOREIGN_TOKEN' && f.refOwner === 'platform'));
    assert.ok(r.findings.some((f) => f.kind === 'unclassified' && f.name === 'LEGACY_TOKEN'));
  });
});

describe('Q-532 negative controls and names-only hygiene', () => {
  const compliant = () => ({
    schemaVersion: 1,
    owners: ['clinic', 'marketplace', 'provider', 'platform', 'pharmacy'],
    secretOwners: { BUSINESS_PG_PASSWORD: 'infra', KIORLY_LEAD_SIGNING_SECRET: 'clinic', ...TARGET_OWNERS },
    secretrefProducts: { clinic: 'clinic', marketplace: 'marketplace', provider: 'provider', platform: 'platform' },
    sharedSecrets: [
      { name: 'SEPARATION_PORT_SECRET', owners: ['platform', 'marketplace', 'provider'], reason: 'existing pair' },
      ...Object.entries(EXPECTED_SHARED).map(([name, owners]) => ({
        name, owners: [...owners], reason: 'ruled pair/group',
        ...(name === 'PARTNER_LEAD_SIGNING_SECRET' ? { aliases: ['KIORLY_LEAD_SIGNING_SECRET'] } : {}),
      })),
    ],
    envFiles: Object.fromEntries(PER_SERVICE_ENV_FILES.map(([path, d]) => [path, {
      owner: d,
      names: { root: 'workspace', path: `infra/tofu/deploy/env/${d}.env.template` },
      perDomainOwners: { FIELD_ENCRYPTION_KEY: d, KIORLY_CLIENT_KEY: d, KIORLY_CLIENT_SECRET: d, ...(d === 'platform' ? { PSP_FAKE_WEBHOOK_SECRET: 'platform' } : {}) },
    }])),
  });

  test('negative controls: dropping any one of 14 names, a wrong owner, or a sharedSecrets entry fails the check', () => {
    assert.deepEqual(checkQ532(compliant()).errors, []);

    for (const name of Object.keys(TARGET_OWNERS)) {
      const m = compliant();
      delete m.secretOwners[name];
      assert.equal(checkQ532(m).ok, false, `missing secretOwners.${name} must fail`);

      const w = compliant();
      w.secretOwners[name] = TARGET_OWNERS[name] === 'clinic' ? 'platform' : 'clinic';
      assert.equal(checkQ532(w).ok, false, `wrong owner for ${name} must fail`);
    }
    const badPsp = compliant();
    badPsp.envFiles['/opt/kx/env/platform.env'].perDomainOwners.PSP_FAKE_WEBHOOK_SECRET = 'marketplace';
    assert.equal(checkQ532(badPsp).ok, false, 'wrong per-domain PSP_FAKE_WEBHOOK_SECRET owner must fail');
    for (const [, domain] of PER_SERVICE_ENV_FILES) {
      const m = compliant();
      delete m.envFiles[`/opt/kx/env/${domain}.env`].perDomainOwners.FIELD_ENCRYPTION_KEY;
      assert.equal(checkQ532(m).ok, false, `missing per-domain FIELD_ENCRYPTION_KEY in ${domain} must fail`);

      const w = compliant();
      w.envFiles[`/opt/kx/env/${domain}.env`].perDomainOwners.FIELD_ENCRYPTION_KEY = domain === 'marketplace' ? 'provider' : 'marketplace';
      assert.equal(checkQ532(w).ok, false, `wrong per-domain FIELD_ENCRYPTION_KEY owner in ${domain} must fail`);
    }
    for (const name of Object.keys(EXPECTED_SHARED)) {
      const m = compliant();
      m.sharedSecrets = m.sharedSecrets.filter((s) => s.name !== name);
      assert.equal(checkQ532(m).ok, false, `missing sharedSecrets.${name} must fail`);
    }
    const narrow = compliant();
    narrow.sharedSecrets.find((s) => s.name === 'KIORLY_RECORD_SHARE_HMAC_SECRET').owners = ['clinic', 'marketplace'];
    assert.equal(checkQ532(narrow).ok, false, 'widened pair narrowed to exclude provider must fail');

    const noAlias = compliant();
    delete noAlias.sharedSecrets.find((s) => s.name === 'PARTNER_LEAD_SIGNING_SECRET').aliases;
    assert.equal(checkQ532(noAlias).ok, false, 'missing recorded alias must fail');

    const legacyMapped = compliant();
    legacyMapped.secretrefProducts[legacyProductName()] = 'marketplace';
    assert.equal(checkQ532(legacyMapped).ok, false, 'mapping the legacy shared product must fail');
  });

  test('shipped config carries no value fields, no secret-like plaintext values and serializes byte-identically', () => {
    const a = loadConfig();
    const b = loadConfig();
    assert.equal(canonical(a), canonical(b));
    const sha1 = createHash('sha256').update(canonical(a)).digest('hex');
    const sha2 = createHash('sha256').update(canonical(b)).digest('hex');
    assert.equal(sha1, sha2);
    const text = JSON.stringify(a);
    assert.equal(/postgres(ql)?:\/\//.test(text), false);
    assert.equal(/BEGIN [A-Z ]*PRIVATE KEY/.test(text), false);

    const forbiddenKeys = new Set(['value', 'values', 'secretValue', 'secret_value', 'plaintext', 'secretString', 'password']);
    const walk = (node, path) => {
      if (Array.isArray(node)) { node.forEach((x, i) => walk(x, `${path}[${i}]`)); return; }
      if (!node || typeof node !== 'object') return;
      for (const [k, v] of Object.entries(node)) {
        assert.equal(forbiddenKeys.has(k), false, `forbidden value-like key ${path}.${k}`);
        if (k !== 'reason' && k !== '_doc' && k !== '_assumptions') assert.equal(typeof v === 'string' && v.includes('='), false, `assignment-looking string at ${path}.${k}`);
        walk(v, `${path}.${k}`);
      }
    };
    for (const k of ['secretOwners', 'secretrefProducts', 'sharedSecrets', 'envFiles']) walk(a[k], k);
  });
});
