import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import {
  EXIT, LABEL, canonical, secretLike, parseDbUrl, classifyValue, parseEnvNames, parseYamlSubset,
  validateConfig, loadConfig, runAudit, runWithNegativeControl, discoverManifests, parseArgs, main, AuditError,
} from './foreign-secret-audit.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'fsa-test-'));
after(() => rmSync(TMP, { recursive: true, force: true }));
let seq = 0;
/** Builds a root directory from { relPath: text }. Sentinel values in the texts are fixture-only. */
const mkRoot = (files) => {
  const d = join(TMP, `r${++seq}`);
  mkdirSync(d, { recursive: true });
  for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); }
  return d;
};
const BASE_CFG = () => ({
  schemaVersion: 1,
  owners: ['a', 'b', 'infra'],
  roots: { r: 'fixture root', s: 'second root' },
  databases: { db_a: 'a', db_b: 'b' },
  roles: [
    { pattern: '^role_a$', owner: 'a', example: 'role_a' },
    { pattern: '^role_b$', owner: 'b', example: 'role_b' },
  ],
  secretrefProducts: { prod_a: 'a', prod_b: 'b' },
  secretOwners: { PW_A: 'a', PW_B: 'b' },
  sharedSecrets: [],
  envFiles: {},
  composeSets: [],
  templates: [],
  ignore: [],
});
const withSet = (services, files, extra = {}) => ({ ...BASE_CFG(), composeSets: [{ id: 'set1', files: [{ root: 'r', path: 'docker-compose.yml' }], services }], ...extra });
const COMPOSE_CLEAN = `
services:
  svc-a:
    image: x
    environment:
      DATABASE_URL: postgresql://role_a:\${PW_A}@h:5432/db_a
  svc-b:
    image: y
    environment: { DATABASE_URL: "postgresql://role_b:\${PW_B}@h:5432/db_b" }
`;
const run = (cfg, roots, o = {}) => runAudit({ config: cfg, roots, ...o });

describe('yaml subset', () => {
  test('block maps, lists, flow collections, quoted scalars with # and anchors', () => {
    const d = parseYamlSubset(`x-l: &l\n  driver: json\nservices:\n  a:\n    logging: *l\n    ports: ["80:80"]\n    environment: { K: "v # not a comment", N: 1 } # trailing\n    list:\n      - one\n      - two: 2\n`);
    assert.equal(d.services.a.logging.driver, 'json');
    assert.deepEqual(d.services.a.ports, ['80:80']);
    assert.equal(d.services.a.environment.K, 'v # not a comment');
    assert.deepEqual(d.services.a.list, ['one', { two: '2' }]);
  });
  test('merge key and same-indent list', () => {
    const d = parseYamlSubset(`base: &b\n  A: "1"\nsvc:\n  <<: *b\n  B: "2"\n  items:\n  - x\n  - y\n`);
    assert.deepEqual(d.svc, { A: '1', B: '2', items: ['x', 'y'] });
  });
  test('unsupported constructs throw (block scalar, tab, multi-document)', () => {
    assert.throws(() => parseYamlSubset('a: |\n  text\n'), /block scalar/);
    assert.throws(() => parseYamlSubset('a:\n\tb: 1\n'), /tab/);
    assert.throws(() => parseYamlSubset('a: 1\n---\nb: 2\n'), /multi-document/);
  });
  test('multi-line flow list is joined', () => {
    assert.deepEqual(parseYamlSubset('a: [ "x",\n  "y" ]\n').a, ['x', 'y']);
  });
});

describe('names and values', () => {
  test('secretLike recognises credentials and skips flags', () => {
    for (const n of ['DATABASE_URL', 'JWT_SECRET', 'KIORLY_CLIENT_KEY', 'POSTGRES_PASSWORD', 'PAYMENT_FINGERPRINT_PEPPER']) assert.equal(secretLike(n), true, n);
    for (const n of ['NODE_ENV', 'PORT', 'SECRET_TTL_SECONDS', 'JOBS_ENABLED', 'PLATFORM_TAG']) assert.equal(secretLike(n), false, n);
  });
  test('parseDbUrl returns user and database only', () => {
    assert.deepEqual(parseDbUrl('postgresql://u:pw@h:5432/d?x=1'), { user: 'u', db: 'd', passwordKind: 'literal' });
    assert.deepEqual(parseDbUrl('postgresql://db.invalid:5432/d'), { user: null, db: 'd', passwordKind: 'none' });
    assert.equal(parseDbUrl('http://x/y'), null);
  });
  test('classifyValue kinds', () => {
    assert.equal(classifyValue('').kind, 'empty');
    assert.equal(classifyValue('${X:-y}').kind, 'placeholder');
    assert.equal(classifyValue('secretref:/prod_a/test/x').product, 'prod_a');
    assert.equal(classifyValue('hunter2-fixture').kind, 'literal');
    assert.equal(classifyValue('postgresql://role_a:${PW_A}@h/db_a').passwordKind, 'placeholder');
  });
  test('parseEnvNames keeps names and kinds, never values', () => {
    const sentinel = 'SENTINEL-VALUE-9f3a';
    const m = parseEnvNames(`# c\nexport A=${sentinel}\nB=\nC=secretref:/prod_a/t/c\nD="\${X}"\n`, 'x.env.example');
    assert.deepEqual([...m.keys()], ['A', 'B', 'C', 'D']);
    assert.equal(m.get('A').kind, 'literal');
    assert.equal(JSON.stringify([...m]).includes(sentinel), false);
  });
  test('parseEnvNames refuses env files that are not templates', () => {
    for (const p of ['.env', 'prod.env', 'config/env/test.env', '.env.local']) assert.throws(() => parseEnvNames('A=1', p), /REFUSED_ENV_FILE/, p);
    assert.doesNotThrow(() => parseEnvNames('A=1', '.env.example'));
  });
});

describe('configuration', () => {
  test('default configuration validates and carries no secret-looking values', () => {
    const cfg = loadConfig();
    assert.equal(cfg.schemaVersion, 1);
    assert.ok(cfg.composeSets.length >= 4 && cfg.templates.length >= 8);
    const text = JSON.stringify(cfg);
    assert.equal(/postgres(ql)?:\/\//.test(text), false);
    assert.equal(/BEGIN [A-Z ]*PRIVATE KEY/.test(text), false);
  });
  test('unknown owner, escaping path and non-template names source are refused', () => {
    assert.throws(() => validateConfig({ ...BASE_CFG(), databases: { x: 'nobody' } }), AuditError);
    assert.throws(() => validateConfig({ ...BASE_CFG(), templates: [{ id: 't', root: 'r', path: '../x.example', owner: 'a' }] }), /without \.\./);
    assert.throws(() => validateConfig({ ...BASE_CFG(), templates: [{ id: 't', root: 'r', path: 'prod.env', owner: 'a' }] }), /not a template/);
    assert.throws(() => validateConfig({ ...BASE_CFG(), envFiles: { f: { owner: 'a', names: { root: 'r', path: '.env' } } } }), /not a template/);
    assert.throws(() => validateConfig({ ...BASE_CFG(), roles: [{ pattern: '^x$', owner: 'a', example: 'y' }] }), /does not match/);
  });
});

describe('audit: findings', () => {
  test('clean compose: complete coverage, 0 foreign, exit 0', () => {
    const root = mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN });
    const r = run(withSet({ 'svc-a': 'a', 'svc-b': 'b' }), { r: root, s: mkRoot({}) });
    assert.equal(r.coverageStatus, 'COMPLETE');
    assert.equal(r.summary.foreign_secrets, 0);
    assert.equal(r.metric.foreign_secrets, 0);
    assert.equal(r.exit, EXIT.OK);
    assert.equal(r.label, LABEL);
    assert.equal(r.criterionClaim, 'NONE');
    assert.equal(r.coverage.servicesParsed, 2);
  });
  test('foreign database in a URL is counted by name and exits 1', () => {
    const root = mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN.replace('/db_a', '/db_b') });
    const r = run(withSet({ 'svc-a': 'a', 'svc-b': 'b' }), { r: root, s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 1);
    assert.equal(r.exit, EXIT.FOREIGN);
    assert.deepEqual(r.findings.map((f) => [f.service, f.name, f.how, f.detail]), [['svc-a', 'DATABASE_URL', 'database', 'db_b']]);
  });
  test('foreign role in a URL is counted', () => {
    const root = mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN.replace('role_a:', 'role_b:') });
    const r = run(withSet({ 'svc-a': 'a', 'svc-b': 'b' }), { r: root, s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 1);
    assert.equal(r.findings[0].how, 'role');
  });
  test('password variable of another owner is foreign; an unmapped secret variable is UNCLASSIFIED (never own)', () => {
    const root = mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN.replace('${PW_A}', '${PW_B}') });
    const r = run(withSet({ 'svc-a': 'a', 'svc-b': 'b' }), { r: root, s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 1);
    const root2 = mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN.replace('${PW_A}', '${PW_MYSTERY}') });
    const r2 = run(withSet({ 'svc-a': 'a', 'svc-b': 'b' }), { r: root2, s: mkRoot({}) });
    assert.equal(r2.summary.unclassified_references, 1);
    assert.equal(r2.coverageStatus, 'UNKNOWN coverage');
    assert.equal(r2.metric.foreign_secrets, null);
    assert.equal(r2.exit, EXIT.UNKNOWN_COVERAGE);
  });
  test('secretref of another product owner is foreign; unmapped product is unclassified', () => {
    const files = { 'docker-compose.yml': 'services:\n  svc-a:\n    environment:\n      API_SECRET: secretref:/prod_b/test/api\n      OTHER_SECRET: secretref:/prod_z/test/api\n' };
    const r = run(withSet({ 'svc-a': 'a' }), { r: mkRoot(files), s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 1);
    assert.equal(r.summary.unclassified_references, 1);
    assert.equal(r.exit, EXIT.FOREIGN);
  });
  test('foreign env_file with a names template: every secret-like name is counted, env file counted', () => {
    const files = { 'docker-compose.yml': 'services:\n  svc-a:\n    env_file: [/opt/b.env]\n', 'b.env.example': 'DB_URL=secretref:/prod_b/t/d\nTOKEN_X=\nPLAIN=1\n' };
    const cfg = withSet({ 'svc-a': 'a' });
    cfg.envFiles = { '/opt/b.env': { owner: 'b', names: { root: 'r', path: 'b.env.example' } } };
    const r = run(cfg, { r: mkRoot(files), s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 2);
    assert.equal(r.summary.foreign_env_files, 1);
    assert.deepEqual(r.findings.filter((f) => f.kind === 'foreign_secret').map((f) => f.name).sort(), ['DB_URL', 'TOKEN_X']);
    assert.equal(r.exit, EXIT.FOREIGN);
  });
  test('foreign env_file without a names source: foreign env file reported, names UNKNOWN, exit 1, metric not 0', () => {
    const cfg = withSet({ 'svc-a': 'a' });
    cfg.envFiles = { '/opt/b.env': { owner: 'b' } };
    const r = run(cfg, { r: mkRoot({ 'docker-compose.yml': 'services:\n  svc-a:\n    env_file:\n      - path: /opt/b.env\n        required: false\n' }), s: mkRoot({}) });
    assert.equal(r.summary.foreign_env_files, 1);
    assert.equal(r.coverageStatus, 'UNKNOWN coverage');
    assert.equal(r.metric.foreign_secrets, null);
    assert.equal(r.exit, EXIT.FOREIGN);
    assert.equal(r.findings.find((f) => f.kind === 'foreign_env_file').detail, 'optional');
  });
  test('own env_file needs no names; env_file missing from the configuration is UNCLASSIFIED', () => {
    const cfg = withSet({ 'svc-a': 'a' });
    cfg.envFiles = { '/opt/a.env': { owner: 'a' } };
    const ok = run(cfg, { r: mkRoot({ 'docker-compose.yml': 'services:\n  svc-a:\n    env_file: [/opt/a.env]\n' }), s: mkRoot({}) });
    assert.equal(ok.exit, EXIT.OK);
    const bad = run(cfg, { r: mkRoot({ 'docker-compose.yml': 'services:\n  svc-a:\n    env_file: [/opt/zzz.env]\n' }), s: mkRoot({}) });
    assert.equal(bad.exit, EXIT.UNKNOWN_COVERAGE);
  });
  test('shared secret allowlist is reported separately and never counted as foreign', () => {
    const cfg = withSet({ 'svc-a': 'a' });
    cfg.secretOwners.PAIR_SECRET = 'b';
    cfg.sharedSecrets = [{ name: 'PAIR_SECRET', owners: ['a', 'b'], reason: 'pair secret of a signed port' }];
    const r = run(cfg, { r: mkRoot({ 'docker-compose.yml': 'services:\n  svc-a:\n    environment:\n      X: ${PAIR_SECRET}\n' }), s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 0);
    assert.equal(r.summary.shared_allowlisted, 1);
    assert.equal(r.exit, EXIT.OK);
  });
  test('override file wins per key and compose list-form environment is read', () => {
    const cfg = withSet({ 'svc-a': 'a' });
    cfg.composeSets[0].files.push({ root: 'r', path: 'override.yml' });
    const root = mkRoot({ 'docker-compose.yml': 'services:\n  svc-a:\n    environment:\n      DATABASE_URL: postgresql://role_b:x@h/db_b\n', 'override.yml': 'services:\n  svc-a:\n    environment:\n      - DATABASE_URL=postgresql://role_a:${PW_A}@h/db_a\n' });
    const r = run(cfg, { r: root, s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 0);
  });
});

describe('audit: fail closed coverage', () => {
  test('root not supplied: services UNKNOWN, metric is null, never 0', () => {
    const r = run(withSet({ 'svc-a': 'a' }), { r: mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN }) });
    assert.equal(r.coverage.roots.s.provided, false);
    assert.equal(r.coverageStatus, 'UNKNOWN coverage');
    assert.equal(r.metric.foreign_secrets, null);
    assert.equal(r.exit, EXIT.UNKNOWN_COVERAGE);
  });
  test('missing file, parse error, mapped service not found, compose service not mapped are all UNKNOWN', () => {
    const roots = (files) => ({ r: mkRoot(files), s: mkRoot({}) });
    const miss = run(withSet({ 'svc-a': 'a' }), roots({}));
    assert.match(miss.coverage.services[0].reasons[0], /SOURCE_MISSING/);
    const parse = run(withSet({ 'svc-a': 'a' }), roots({ 'docker-compose.yml': 'services:\n  svc-a:\n    command: |\n      echo hi\n' }));
    assert.match(parse.coverage.services[0].reasons[0], /PARSE_ERROR/);
    const nf = run(withSet({ 'svc-a': 'a', 'svc-zzz': 'b' }), roots({ 'docker-compose.yml': COMPOSE_CLEAN }));
    assert.ok(nf.coverage.services.some((s) => s.service === 'svc-zzz' && s.reasons.includes('SERVICE_NOT_FOUND')));
    const um = run(withSet({ 'svc-a': 'a' }), roots({ 'docker-compose.yml': COMPOSE_CLEAN }));
    assert.ok(um.coverage.services.some((s) => s.service === 'svc-b' && s.reasons.includes('UNMAPPED_SERVICE')));
    for (const r of [miss, parse, nf, um]) { assert.equal(r.coverageStatus, 'UNKNOWN coverage'); assert.equal(r.exit, EXIT.UNKNOWN_COVERAGE); }
  });
  test('unlisted manifest on disk is UNKNOWN; non-template env file is refused and never read; ignore prefix is reported', () => {
    const SENT = 'NEVER-READ-SENTINEL-77';
    const root = mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN, 'extra/docker-compose.other.yml': 'services: {}\n', 'cfg/prod.env': `API_SECRET=${SENT}\n`, 'fixtures/x/.env.example': 'A=1\n' });
    const cfg = withSet({ 'svc-a': 'a', 'svc-b': 'b' });
    cfg.ignore = [{ root: 'r', prefix: 'fixtures/', reason: 'fixture' }];
    const r = run(cfg, { r: root, s: mkRoot({}) });
    assert.deepEqual(r.coverage.unlistedManifests, [{ path: 'extra/docker-compose.other.yml', root: 'r' }]);
    assert.deepEqual(r.coverage.refusedEnvFiles, [{ path: 'cfg/prod.env', root: 'r' }]);
    assert.equal(r.coverage.ignoredManifests.length, 1);
    assert.equal(r.exit, EXIT.UNKNOWN_COVERAGE);
    assert.equal(JSON.stringify(r).includes(SENT), false);
    assert.equal(r.inputs.some((i) => i.path.endsWith('prod.env')), false);
  });
  test('discoverManifests skips node_modules and non-manifest files such as env.ts', () => {
    const root = mkRoot({ 'node_modules/x/docker-compose.yml': '', 'src/env.ts': '', 'a/.env.example': '', 'a/b/docker-compose.dev.yaml': '' });
    assert.deepEqual(discoverManifests(root), ['a/.env.example', 'a/b/docker-compose.dev.yaml']);
  });
  test('a template is read as a service of its owner and its foreign URL is found', () => {
    const cfg = { ...BASE_CFG(), templates: [{ id: 'tpl', root: 'r', path: 'x.env.example', owner: 'a' }] };
    const root = mkRoot({ 'x.env.example': 'DATABASE_URL=postgresql://role_a:changeme@h/db_b\nJWT_SECRET=\n' });
    const r = run(cfg, { r: root, s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 1);
  });
});

describe('negative control, determinism, no values', () => {
  test('negative control: injecting a foreign reference raises the count and exits 1', () => {
    const roots = { r: mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN }), s: mkRoot({}) };
    const cfg = withSet({ 'svc-a': 'a', 'svc-b': 'b' });
    const base = run(cfg, roots);
    assert.equal(base.exit, EXIT.OK);
    const ctl = runWithNegativeControl({ config: cfg, roots });
    assert.equal(ctl.negativeControl.fired, true);
    assert.equal(ctl.negativeControl.baselineForeign, 0);
    assert.equal(ctl.negativeControl.injectedForeign, 1);
    assert.equal(ctl.exit, EXIT.FOREIGN);
    assert.ok(ctl.summary.foreign_secrets > 0);
  });
  test('negative control with no parsed service does not fire and cannot report 0', () => {
    const ctl = runWithNegativeControl({ config: withSet({ 'svc-a': 'a' }), roots: { r: mkRoot({}), s: mkRoot({}) } });
    assert.equal(ctl.negativeControl.fired, false);
    assert.equal(ctl.metric.foreign_secrets, null);
    assert.notEqual(ctl.exit, EXIT.OK);
  });
  test('deterministic: the same inputs give an identical report and hash', () => {
    const roots = { r: mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN }), s: mkRoot({}) };
    const a = run(withSet({ 'svc-a': 'a', 'svc-b': 'b' }), roots);
    const b = run(withSet({ 'svc-b': 'b', 'svc-a': 'a' }), roots);
    assert.equal(canonical(a), canonical(b));
    assert.match(a.reportSha256, /^[0-9a-f]{64}$/);
  });
  test('report never contains a value from a compose file or template (names only)', () => {
    const V = ['SENTINEL-PW-1a2b', 'SENTINEL-TOKEN-3c4d'];
    const root = mkRoot({ 'docker-compose.yml': `services:\n  svc-a:\n    environment:\n      API_TOKEN: ${V[1]}\n      DATABASE_URL: postgresql://role_b:${V[0]}@h/db_b\n`, 'x.env.example': `JWT_SECRET=${V[0]}\n` });
    const cfg = withSet({ 'svc-a': 'a' }, null, { templates: [{ id: 'tpl', root: 'r', path: 'x.env.example', owner: 'a' }] });
    const r = run(cfg, { r: root, s: mkRoot({}) });
    const text = JSON.stringify(r);
    for (const v of V) assert.equal(text.includes(v), false, v);
    assert.ok(r.literalSecretNames.includes('set1/svc-a:API_TOKEN'));
  });
});

describe('cli', () => {
  const io = () => { const o = { out: '', err: '' }; return [o, { stdout: (s) => { o.out += s; }, stderr: (s) => { o.err += s; } }]; };
  const cfgFile = (cfg) => { const f = join(TMP, `cfg${++seq}.json`); writeFileSync(f, JSON.stringify(cfg)); return f; };
  test('parseArgs: roots, duplicate and unknown arguments', () => {
    assert.equal(parseArgs(['--root', 'a=/x']).roots.a, '/x');
    assert.throws(() => parseArgs(['--root', 'a=/x', '--root', 'a=/y']), AuditError);
    assert.throws(() => parseArgs(['--nope']), /unknown argument/);
    assert.throws(() => parseArgs(['--root', 'bad']), /name=/);
  });
  test('main: exit 0 on a clean tree and writes canonical JSON to --out', () => {
    const roots = [mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN }), mkRoot({})];
    const out = join(TMP, `out${++seq}.json`);
    const [o, h] = io();
    const code = main(['--config', cfgFile(withSet({ 'svc-a': 'a', 'svc-b': 'b' })), '--root', `r=${roots[0]}`, '--root', `s=${roots[1]}`, '--out', out], h);
    assert.equal(code, 0);
    const rep = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(rep.summary.foreign_secrets, 0);
    assert.match(o.err, /FIXTURE_TESTED/);
  });
  test('main: --negative-control exits 1; unknown root and bad config exit 2', () => {
    const roots = [mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN }), mkRoot({})];
    const f = cfgFile(withSet({ 'svc-a': 'a', 'svc-b': 'b' }));
    const [o1, h1] = io();
    assert.equal(main(['--config', f, '--root', `r=${roots[0]}`, '--root', `s=${roots[1]}`, '--negative-control'], h1), EXIT.FOREIGN);
    assert.equal(JSON.parse(o1.out).negativeControl.fired, true);
    const [, h2] = io();
    assert.equal(main(['--config', f, '--root', `zzz=${roots[0]}`], h2), EXIT.USAGE);
    const [, h3] = io();
    assert.equal(main(['--config', join(TMP, 'does-not-exist.json')], h3), EXIT.USAGE);
    const [, h4] = io();
    assert.equal(main(['--config', cfgFile({ schemaVersion: 2 })], h4), EXIT.USAGE);
  });
  test('main: nothing is written to --out on a usage error', () => {
    const out = join(TMP, `never${++seq}.json`);
    const [, h] = io();
    assert.equal(main(['--out', out, '--bogus'], h), EXIT.USAGE);
    assert.throws(() => readFileSync(out), /ENOENT/);
  });
});

describe('GitHub workflow secret references (C02 task 5 wiring)', () => {
  const WF = (env) => `name: x\non: push\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n        env:\n${env}\n`;
  const cfgWf = (extra) => withSet({ 'svc-a': 'a', 'svc-b': 'b' }, null, { workflows: [{ id: 'wf-a', owner: 'a', root: 'r', path: '.github/workflows/a.yml' }], ...extra });
  const rootWf = (env) => mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN, '.github/workflows/a.yml': WF(env) });
  test('own secret only: COMPLETE, 0 foreign, exit 0', () => {
    const r = run(cfgWf(), { r: rootWf('          K: ${{ secrets.PW_A }}'), s: mkRoot({}) });
    assert.equal(r.coverageStatus, 'COMPLETE'); assert.equal(r.metric.foreign_secrets, 0); assert.equal(r.exit, EXIT.OK);
    assert.ok(r.coverage.services.some((s) => s.service === 'wf-a' && s.status === 'PARSED'));
  });
  test('foreign workflow secret is counted, exit 1, names only', () => {
    const r = run(cfgWf(), { r: rootWf('          K: ${{ SECRETS.PW_B }}'), s: mkRoot({}) });
    assert.equal(r.summary.foreign_secrets, 1); assert.equal(r.exit, EXIT.FOREIGN); assert.equal(r.metric.foreign_secrets, 1);
    assert.ok(r.findings.some((f) => f.service === 'wf-a' && f.name === 'PW_B'));
  });
  test('unclassified, inherit, enumeration and unparseable workflows are UNKNOWN, never a zero', () => {
    for (const env of ['          K: ${{ secrets.NOT_LISTED }}', '          K: ${{ toJSON(secrets) }}', '          K: ${{ secrets[env.X] }}']) {
      const r = run(cfgWf(), { r: rootWf(env), s: mkRoot({}) });
      assert.equal(r.coverageStatus, 'UNKNOWN coverage', env); assert.equal(r.metric.foreign_secrets, null, env); assert.equal(r.exit, EXIT.UNKNOWN_COVERAGE, env);
    }
    const inh = run(cfgWf(), { r: mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN, '.github/workflows/a.yml': 'jobs:\n  c:\n    uses: o/r/.github/workflows/w.yml@v1\n    secrets: inherit\n' }), s: mkRoot({}) });
    assert.equal(inh.exit, EXIT.UNKNOWN_COVERAGE);
    const bad = run(cfgWf(), { r: mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN, '.github/workflows/a.yml': 'on: push\n' }), s: mkRoot({}) });
    assert.equal(bad.exit, EXIT.UNKNOWN_COVERAGE); assert.equal(bad.metric.foreign_secrets, null);
  });
  test('missing workflow file or missing root is UNKNOWN, notParsed still declared', () => {
    const r = run(cfgWf(), { r: mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN }), s: mkRoot({}) });
    assert.equal(r.exit, EXIT.UNKNOWN_COVERAGE); assert.equal(r.metric.foreign_secrets, null);
    assert.ok(r.coverage.services.find((s) => s.service === 'wf-a').reasons.some((x) => x.startsWith('SOURCE_MISSING')));
    assert.ok(r.notParsed.includes('GitHub workflow secrets'));
  });
  test('invalid workflows configuration is rejected; without the key behaviour is unchanged', () => {
    assert.throws(() => validateConfig({ ...cfgWf(), workflows: [{ id: 'w', owner: 'zz', root: 'r', path: 'x.yml' }] }), AuditError);
    assert.throws(() => validateConfig({ ...cfgWf(), workflows: 'x' }), AuditError);
    const r = run(withSet({ 'svc-a': 'a', 'svc-b': 'b' }), { r: mkRoot({ 'docker-compose.yml': COMPOSE_CLEAN }), s: mkRoot({}) });
    assert.equal(r.exit, EXIT.OK);
  });
});
