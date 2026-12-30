// Round 5 (reviews 162/163): the equivalence tool must NEVER print an input value, and its secret scan is two-layered by design.
// Sentinel secrets (obviously fake, all containing SENTINEL or listed exactly) are pushed through every row, as values, as key names and as
// object keys; none may appear in stdout, stderr, the exit message, the JSON report or any thrown error.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from './test-env-equivalence.mjs';

const { evaluate, rowDigest, ROW_IDS, EQUIVALENT } = M;
const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'test-env-equivalence.mjs');
const H = (c) => c.repeat(64);
const mk = (env) => {
  const r = {
    Q1: { host: env === 'TEST' ? 'test.example.test' : 'demo.example.test', sha: 'a'.repeat(40) },
    Q2: { imageDigest: `sha256:${H('b')}` },
    Q3: { handler: 'index.handler', codeSha256: 'abc=', runtime: 'nodejs22.x' },
    Q4: { seedVariables: { MODE: 'mock' }, appRunnerKeys: ['A'] },
    Q5: { heads: ['20261201_a'], pendingMigrations: 0 },
    Q6: { trustShape: 'sso', dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
    Q7: { flags: { 'clinic.x': true }, launchLockedUnchanged: true },
    Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['o.example.test'] },
    Q9: { pilotHits: 0, mode: 'mock' },
    Q10: { reviewer: 'indep', builders: ['b'], coordinatorDecision: 'RECORDED', outputSha256: {} },
  };
  const side = { schemaVersion: 1, environment: env, rows: r };
  return rebind(side);
};
const rebind = (s) => { for (const k of ROW_IDS.slice(0, 9)) s.rows.Q10.outputSha256[k] = rowDigest(s.rows[k]); return s; };
const pair = () => [mk('TEST'), mk('DEMO')];

// ---- the sentinel set (every one must be refused AND never echoed)
const VALUE_SECRETS = [
  ['aws-akia', 'AKIA' + 'SENTINELQ7XXA001'],
  ['aws-asia', 'ASIA' + 'SENTINELQ7XXA002'],
  ['bearer', 'Bearer SENTINELBEARERTOKENQ7'],
  ['jwt', 'eyJSENTINELHEAD.eyJSENTINELBODY.SENTINELSIGQ7'],
  ['pem', '-----BEGIN RSA PRIVATE KEY-----SENTINEL'],
  ['base64-40', 'SENTINELq7/Base64+secretValue0123456789A'],
  ['hex-blob', '5e17a1e15e17a1e15e17a1e15e17a1e15e17a1e1'],
  ['github', `ghp_${'SENTINELq7'.repeat(4)}`],
];
const KEY_NAMES = ['accessKeyId', 'secretValue', 'secretAccessKey', 'secret', 'password', 'passwd', 'apiKey', 'authorization', 'bearer', 'privateKey', 'credentials', 'credential', 'token', 'access_key_id', 'SECRET-VALUE', 'ClientSecret'];
const PLAIN_SECRET = 'SENTINEL_PLAIN_VALUE_Q7';
const ALL_SECRETS = [...VALUE_SECRETS.map(([, s]) => s), PLAIN_SECRET, ...KEY_NAMES.filter((k) => !/^(secret|password|token|credential|credentials|bearer|authorization)$/.test(k))];
const leaks = (text) => ALL_SECRETS.filter((s) => text.includes(s)).concat(/SENTINEL/i.test(text) ? ['SENTINEL marker'] : []);
const noLeak = (text, what) => assert.deepEqual(leaks(text), [], `${what} leaked an input value`);

// ---- every injection: value sentinels into each string leaf, name sentinels and shaped keys as extra keys in each row and in the flags map
const stringLeaves = (side) => {
  const out = [];
  const walk = (v, path) => { if (typeof v === 'string') out.push(path); else if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i])); else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], [...path, k]); };
  for (const id of ROW_IDS) walk(side.rows[id], [id]);
  return out;
};
const setAt = (o, path, val) => { const p = path.slice(0, -1).reduce((a, k) => a[k], o); p[path[path.length - 1]] = val; };
const injections = () => {
  const cases = [];
  const leaves = stringLeaves(mk('TEST'));
  for (const path of leaves) for (const [n, s] of VALUE_SECRETS) {
    if (n === 'hex-blob' && ((path[0] === 'Q10' && path[1] === 'outputSha256') || (path[0] === 'Q1' && path[1] === 'sha') || (path[0] === 'Q2' && path[1] === 'imageDigest'))) continue; // hash fields: a bare hex value is a malformed hash (UNVERIFIED), not a secret
    cases.push({ tag: `${path.join('.')} <- value ${n}`, row: path[0], apply: (side) => setAt(side.rows, path, s) });
  }
  for (const id of ROW_IDS) {
    for (const k of KEY_NAMES) cases.push({ tag: `${id} + key name ${k}`, row: id, apply: (side) => { side.rows[id][k] = PLAIN_SECRET; } });
    for (const [n, s] of VALUE_SECRETS) cases.push({ tag: `${id} + shaped key ${n}`, row: id, apply: (side) => { side.rows[id][s] = true; } });
  }
  for (const [n, s] of VALUE_SECRETS) cases.push({ tag: `Q7.flags + shaped flag key ${n}`, row: 'Q7', apply: (side) => { side.rows.Q7.flags[s] = true; } });
  for (const k of KEY_NAMES) cases.push({ tag: `Q7.flags + flag key ${k}`, row: 'Q7', apply: (side) => { side.rows.Q7.flags[k.toLowerCase()] = true; } });
  return cases;
};

test('sentinel run: every injected secret is INVALID_INPUT and no input value appears anywhere in the report', () => {
  const cases = injections();
  assert.ok(cases.length > 400, `cases ${cases.length}`);
  for (const c of cases) {
    for (const where of ['test-only', 'demo-only']) {
      const [t, d] = pair(); c.apply(where === 'test-only' ? t : d);
      const rep = evaluate(t, d);
      assert.equal(rep.verdict, 'INVALID_INPUT', `${c.tag} [${where}]`);
      assert.deepEqual(rep.rows, [], `${c.tag}: no row evidence echoes the secret`);
      noLeak(JSON.stringify(rep), `${c.tag} [${where}]`);
    }
  }
});

test('error text carries only the key path and a reason code (never a key or value)', () => {
  const [t, d] = pair(); t.rows.Q3.accessKeyId = PLAIN_SECRET; t.rows.Q7.flags[VALUE_SECRETS[0][1]] = true;
  const rep = evaluate(t, d);
  assert.equal(rep.verdict, 'INVALID_INPUT');
  for (const e of rep.errors) assert.match(e, /^test: [A-Z_]+ at \$[A-Za-z0-9_.#\[\]$]*$/, e);
});

test('CLI: every row, all sentinels at once, text and --json modes: exit 2, nothing leaked in stdout, stderr or messages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'teq5-'));
  try {
    const w = (n, o) => { const p = join(dir, n); writeFileSync(p, typeof o === 'string' ? o : JSON.stringify(o)); return p; };
    const good = w('d.json', mk('DEMO'));
    for (const id of ROW_IDS) {
      const t = mk('TEST');
      for (const k of KEY_NAMES) t.rows[id][k] = PLAIN_SECRET;
      for (const [, s] of VALUE_SECRETS) t.rows[id][s] = true;
      const tp = w(`t-${id}.json`, t);
      for (const extra of [[], ['--json']]) {
        const r = spawnSync(process.execPath, [SCRIPT, '--test', tp, '--demo', good, ...extra], { encoding: 'utf8' });
        assert.equal(r.status, 2, `${id} ${extra}`);
        noLeak(`${r.stdout}\n${r.stderr}`, `CLI ${id} ${extra}`);
      }
    }
    // unparsable file that merely contains a sentinel: the JSON parser message (which quotes input) must not be echoed
    const garbage = w('g.json', `{"a": SENTINEL_PLAIN_VALUE_Q7 ${VALUE_SECRETS[0][1]}`);
    const r = spawnSync(process.execPath, [SCRIPT, '--test', garbage, '--demo', good], { encoding: 'utf8' });
    assert.equal(r.status, 2); noLeak(`${r.stdout}\n${r.stderr}`, 'CLI garbage file');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('exceptions thrown while reading hostile input never carry input text (Proxy, getter, throwing toJSON)', () => {
  const boom = () => { throw new Error(`SENTINEL thrown ${PLAIN_SECRET}`); };
  const hostile = [
    new Proxy({}, { ownKeys: boom, get: boom, getOwnPropertyDescriptor: boom, has: boom, getPrototypeOf: boom }),
    new Proxy([], { get: boom, ownKeys: boom, getOwnPropertyDescriptor: boom }),
    Object.defineProperty({}, 'a', { enumerable: true, get: boom }),
    { toJSON: boom },
  ];
  for (const h of hostile) for (const slot of ['Q3', 'Q9', 'top']) {
    const [t, d] = pair();
    if (slot === 'top') t.extra = h; else t.rows[slot].handler = h;
    let rep; assert.doesNotThrow(() => { rep = evaluate(t, d); });
    assert.equal(rep.verdict, 'INVALID_INPUT');
    noLeak(JSON.stringify(rep), 'hostile object report');
  }
});

test('plain differing values are never echoed in reasons, only their digest', () => {
  const cases = [
    ['Q1', 'sha', 'f'.repeat(40), (r) => r.sha], ['Q3', 'handler', 'zz-unique-handler.main', (r) => r.handler], ['Q3', 'runtime', 'zz-unique-runtime', (r) => r.runtime],
    ['Q6', 'applicantStatus', 'ZZ_UNIQUE_STATUS', (r) => r.applicantStatus], ['Q8', 'engine', 'zz-unique-engine', (r) => r.engine],
    ['Q9', 'mode', 'zz-unique-mode', (r) => r.mode], ['Q10', 'coordinatorDecision', 'ZZ_UNIQUE_DECISION', (r) => r.coordinatorDecision], ['Q10', 'reviewer', 'zz-unique-reviewer', (r) => r.reviewer],
  ];
  for (const [q, f, v] of cases) {
    const [t, d] = pair(); t.rows[q][f] = v; rebind(t); rebind(d);
    const rep = evaluate(t, d);
    const text = JSON.stringify(rep.rows.flatMap((r) => r.reasons)) + JSON.stringify(rep.errors);
    assert.ok(!text.includes(v), `${q}.${f} value echoed in a reason`);
  }
  const [t, d] = pair(); t.rows.Q7.flags['clinic.zz-unique-flag'] = true; rebind(t);
  assert.ok(!JSON.stringify(evaluate(t, d).rows.flatMap((r) => r.reasons)).includes('zz-unique-flag'));
});

test('unknown keys are reported by position, never by content', () => {
  const [t, d] = pair(); t.rows.Q2['zz-unique-extra-key'] = 'x'; rebind(t);
  assert.ok(!JSON.stringify(evaluate(t, d).rows.flatMap((r) => r.reasons)).includes('zz-unique-extra-key'));
  const [t2, d2] = pair(); t2['zz-unique-top-key'] = 1; t2.rows['zz-unique-row-key'] = {};
  const rep = evaluate(t2, d2); assert.ok(!JSON.stringify(rep).includes('zz-unique'));
  const [t3, d3] = pair(); t3.environment = 'zz-unique-env'; assert.ok(!JSON.stringify(evaluate(t3, d3)).includes('zz-unique-env'));
});

// ---- layer 1: key-name list (whole normalized key / trailing words), NOT a substring of identifiers
test('key-name layer refuses credential key names (innocuous values), case-insensitive and separator-insensitive', () => {
  for (const k of [...KEY_NAMES, 'AccessKeyId', 'ACCESSKEYID', 'access.key.id', 'secretvalue', 'Passwd', 'API_KEY', 'private-key', 'Authorization', 'Bearer', 'ＳＥＣＲＥＴ', 'sec\u200bret', 'authToken', 'x.accessKeyId']) {
    for (const where of ['Q3', 'Q9', 'Q7']) { const [t, d] = pair(); t.rows[where][k] = 'x'; assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${k} in ${where}`); }
  }
});
test('the 168+ real flag names pass the whole scan (no substring false positive such as clinic.credential_alerts) and reach EQUIVALENT', () => {
  const inv = JSON.parse(readFileSync(join(HERE, '../../_docs/flags/FLAG_INVENTORY.json'), 'utf8'));
  const names = inv.rows.map((r) => r.key).filter((k) => /^[a-z][a-z0-9._-]*$/.test(k));
  assert.ok(names.length >= 168 - 5, `names ${names.length}`);
  assert.ok(names.includes('clinic.credential_alerts'));
  const [t, d] = pair(); const flags = Object.fromEntries(names.map((k) => [k, true])); t.rows.Q7.flags = { ...flags }; d.rows.Q7.flags = { ...flags }; rebind(t); rebind(d);
  const rep = evaluate(t, d);
  assert.equal(rep.verdict, EQUIVALENT, JSON.stringify(rep.errors));
  assert.deepEqual(M.scanSide(t), {}); assert.deepEqual(M.scanSide(d), {});
  const [t2, d2] = pair(); t2.rows.Q7.flags = { 'clinic.credential_alerts': true, 'clinic.token_refresh': true, 'clinic.password_reset': true, 'clinic.secret_santa': true }; d2.rows.Q7.flags = { ...t2.rows.Q7.flags };
  rebind(t2); rebind(d2); assert.equal(evaluate(t2, d2).verdict, EQUIVALENT);
});

// ---- layer 2: value-shape rules on values AND keys
test('value-shape layer: bearer values, JWTs, AKIA/ASIA ids, PEM, GitHub tokens and long blobs are refused as values in every string field', () => {
  for (const [n, s] of VALUE_SECRETS) for (const path of stringLeaves(mk('TEST'))) {
    if (n === 'hex-blob' && ((path[0] === 'Q10' && path[1] === 'outputSha256') || (path[0] === 'Q1' && path[1] === 'sha') || (path[0] === 'Q2' && path[1] === 'imageDigest'))) continue; // hash fields: a bare hex value is a malformed hash (UNVERIFIED), not a secret
    const [t, d] = pair(); setAt(t.rows, path, s); assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${n} at ${path.join('.')}`);
  }
});
test('value-shape layer also applies to object KEYS (a secret used as a key)', () => {
  for (const [n, s] of VALUE_SECRETS) for (const id of ROW_IDS) { const [t, d] = pair(); t.rows[id][s] = 1; assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${n} as key in ${id}`); }
  for (const [n, s] of VALUE_SECRETS) { const [t, d] = pair(); t[s] = 1; assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${n} as top-level key`); }
  for (const [n, s] of VALUE_SECRETS) { const [t, d] = pair(); t.rows[s] = {}; assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${n} as rows key`); }
});
test('legitimate hash fields (git sha, image digest, code sha256, Q10 digests) are not mistaken for blobs', () => {
  assert.equal(evaluate(...pair()).verdict, EQUIVALENT);
  assert.deepEqual(M.scanSide(mk('TEST')), {});
});

// ---- arrays must be plain
test('arrays must be plain: no extra named property, no symbol, no non-enumerable property, no hole, no accessor, applied recursively', () => {
  const named = () => { const a = ['x']; a.extra = 'y'; return a; };
  const sym = () => { const a = ['x']; a[Symbol('s')] = 1; return a; };
  const hidden = () => { const a = ['x']; Object.defineProperty(a, 'h', { value: 1, enumerable: false }); return a; };
  const hole = () => { const a = ['x']; a.length = 2; return a; };
  const accessor = () => { const a = []; Object.defineProperty(a, '0', { enumerable: true, get: () => 'x' }); return a; };
  const nested = () => [named()];
  const deepInObject = () => ({ list: [named()] });
  for (const [name, mkArr] of Object.entries({ named, sym, hidden, hole, accessor, nested })) {
    for (const [q, f] of [['Q5', 'heads'], ['Q4', 'appRunnerKeys'], ['Q8', 'cloudfrontOrigins'], ['Q10', 'builders']]) {
      const [t, d] = pair(); t.rows[q][f] = mkArr(); d.rows[q][f] = mkArr(); rebind(t); rebind(d);
      assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${name} in ${q}.${f}`);
    }
    const [t, d] = pair(); t.rows.Q3.handler = mkArr(); assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${name} in a scalar slot`);
  }
  const [t, d] = pair(); t.rows.Q6.trustShape = deepInObject(); assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT');
  const [t2, d2] = pair(); t2.rows.Q7.flags.sym = 1; Object.defineProperty(t2.rows.Q7.flags, Symbol('k'), { value: true, enumerable: true }); assert.equal(evaluate(t2, d2).verdict, 'INVALID_INPUT');
  const [t3, d3] = pair(); Object.defineProperty(t3.rows.Q9, 'hidden', { value: 1, enumerable: false }); assert.equal(evaluate(t3, d3).verdict, 'INVALID_INPUT');
  const a = ['x']; assert.equal(Object.keys(a).length, a.length); // the plain baseline passes
  const [t4, d4] = pair(); t4.rows.Q5.heads = ['20261201_a']; d4.rows.Q5.heads = ['20261201_a']; rebind(t4); rebind(d4); assert.equal(evaluate(t4, d4).verdict, EQUIVALENT);
});

// ---- (d) table-driven: remove the scan layer by layer and see failures
const LAYER_CASES = [
  { layer: 'key-name', tag: 'accessKeyId', mut: (s) => { s.rows.Q3.accessKeyId = 'x'; } },
  { layer: 'key-name', tag: 'secretValue', mut: (s) => { s.rows.Q9.secretValue = 'x'; } },
  { layer: 'key-name', tag: 'credentials in flags map', mut: (s) => { s.rows.Q7.flags.credentials = true; } },
  { layer: 'value-shape', tag: 'AKIA value', mut: (s) => { s.rows.Q3.handler = 'AKIA' + 'SENTINELQ7XXA001'; } },
  { layer: 'value-shape', tag: 'Bearer value', mut: (s) => { s.rows.Q3.runtime = 'Bearer SENTINELBEARERTOKENQ7'; } },
  { layer: 'value-shape', tag: 'JWT value', mut: (s) => { s.rows.Q8.engine = 'eyJSENTINELHEAD.eyJSENTINELBODY.SENTINELSIGQ7'; } },
  { layer: 'value-shape', tag: 'PEM value', mut: (s) => { s.rows.Q9.mode = '-----BEGIN RSA PRIVATE KEY-----'; } },
  { layer: 'key-shape', tag: 'AKIA as key', mut: (s) => { s.rows.Q7.flags['AKIA' + 'SENTINELQ7XXA001'] = true; } },
  { layer: 'key-shape', tag: 'JWT as key', mut: (s) => { s.rows.Q9['eyJSENTINELHEAD.eyJSENTINELBODY.SENTINELSIGQ7'] = 1; } },
  { layer: 'key-shape', tag: 'Bearer as key', mut: (s) => { s.rows.Q2['Bearer SENTINELBEARERTOKENQ7'] = 1; } },
  { layer: 'blob', tag: 'base64 40 value', mut: (s) => { s.rows.Q3.handler = 'SENTINELq7/Base64+secretValue0123456789A'; } },
  { layer: 'blob', tag: 'hex 40 value', mut: (s) => { s.rows.Q8.instanceClass = '5e17a1e15e17a1e15e17a1e15e17a1e15e17a1e1'; } },
  { layer: 'blob', tag: 'hex as key', mut: (s) => { s.rows.Q9['5e17a1e15e17a1e15e17a1e15e17a1e15e17a1e1'] = 1; } },
  { layer: 'structure', tag: 'array with named property', mut: (s) => { s.rows.Q5.heads.extra = 'y'; } },
  { layer: 'structure', tag: 'array with symbol', mut: (s) => { s.rows.Q5.heads[Symbol('s')] = 1; } },
  { layer: 'structure', tag: 'sparse array', mut: (s) => { s.rows.Q5.heads.length = 3; } },
  { layer: 'structure', tag: 'non-enumerable object property', mut: (s) => { Object.defineProperty(s.rows.Q9, 'hidden', { value: 1, enumerable: false }); } },
];
test('layer table: the full scan catches every case, and removing exactly its layer lets that case through (each layer is load-bearing)', () => {
  assert.ok(Array.isArray(M.SCAN_LAYERS) && M.SCAN_LAYERS.length >= 5, 'SCAN_LAYERS exported');
  const names = [...M.SCAN_LAYERS];
  assert.deepEqual([...new Set(LAYER_CASES.map((c) => c.layer))].sort(), [...names].sort(), 'every layer has at least one case and every case names a real layer');
  for (const c of LAYER_CASES) {
    const [t, d] = pair(); c.mut(t); rebind(t);
    assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${c.layer}: ${c.tag} (full scan)`);
    for (const layer of names) {
      const reduced = names.filter((n) => n !== layer);
      const [t2, d2] = pair(); c.mut(t2); rebind(t2);
      const rep = evaluate(t2, d2, { layers: reduced });
      if (layer === c.layer) assert.notEqual(rep.verdict, 'INVALID_INPUT', `${c.layer}: ${c.tag} must pass when ${layer} is removed (layer is dead weight otherwise)`);
      else assert.equal(rep.verdict, 'INVALID_INPUT', `${c.layer}: ${c.tag} must still be caught when only ${layer} is removed`);
    }
    const [t3, d3] = pair(); c.mut(t3); rebind(t3);
    assert.notEqual(evaluate(t3, d3, { layers: [] }).verdict, 'INVALID_INPUT', `${c.tag}: with no layer nothing is refused by the scan`);
  }
});
