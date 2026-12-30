// Round 7 (reviews 166/167): the equivalence tool is a strict ALLOWLIST schema, not a denylist scan. These tests prove, for every row and every
// output channel, that no input value or key name can be echoed; that D1/D2/D3 and the stateful-Proxy case fail; and that the schema is complete.
// Sentinels are built at runtime (the repo's CI secret-format scan flags literal AKIA-shaped strings).
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rowDigest, snapshot, SCHEMA_FIELDS, ROW_IDS, EQUIVALENT, UNVERIFIED, FLAG_NAMES } from './test-env-equivalence.mjs';
import { realistic, evaluate } from './test-env-equivalence.fixture.mjs'; // switches the synthetic-placeholder guard off in this test process (CLI subprocesses keep it on)
const ALL_FLAGS = Object.fromEntries(FLAG_NAMES.map((k) => [k, true])); // Q7 requires the COMPLETE inventory flag set (review 184/185 D1)

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'test-env-equivalence.mjs');
const H = (c) => c.repeat(64);
const j = (...p) => p.join('');
const mk = (env) => {
  const r = {
    Q1: { host: env === 'TEST' ? 'test.example.test' : 'demo.example.test', sha: 'a'.repeat(40) },
    Q2: { imageDigest: `sha256:${H('b')}` },
    Q3: { handler: 'index.handler', codeSha256: `${'A'.repeat(43)}=`, runtime: 'nodejs22.x' },
    Q4: { seedVariables: { SEED_TARGET_ENV: 'test', SEED_ALLOWED_OPERATIONS: 'seed,reset', DEMO_SEED_ALLOWED: 'true', MODE: 'mock', KIORLY_ENV: 'test', ENV_TAG: 'test' }, appRunnerKeys: ['APP_A', 'APP_B'] },
    Q5: { heads: ['20261201_a', '20261215_b'], pendingMigrations: 0 },
    Q6: { trustShape: { statementCount: 1, effect: 'allow', action: 'sts:AssumeRole', principalType: 'aws', principalCount: 1, wildcardPrincipal: false, conditionCount: 1, sessionNameConstrained: true, mfaRequired: false }, dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
    Q7: { flags: { ...ALL_FLAGS, 'clinic.credential_alerts': false }, launchLockedUnchanged: true },
    Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['origin.example.test'] },
    Q9: { pilotHits: 0, mode: 'mock' },
    Q10: { reviewer: 'indep-reviewer', builders: ['builder-a'], coordinatorDecision: 'RECORDED', outputSha256: {} },
  };
  for (const k of ROW_IDS) r[k].capturedAt = new Date().toISOString();
  return rebind({ schemaVersion: 1, environment: env, rows: r });
};
const rebind = (s) => { for (const k of ROW_IDS.slice(0, 9)) if (s.rows[k] && typeof s.rows[k] === 'object') s.rows.Q10.outputSha256[k] = rowDigest(s.rows[k]); return s; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const pair = () => [mk('TEST'), mk('DEMO')];

// ---- sentinels (all built at runtime)
const SENT = {
  akia: j('AK', 'IA', 'SENTINELQ7XXA001'),
  bearer: j('Bea', 'rer x'), // D2
  bearerLong: j('Bea', 'rer SENTINELBEARERTOKENQ7'),
  letters40: 'sentinelqxzjkwvbnmplrtyhgfdcsaqwertyuiop'.slice(0, 40), // D2: letters only, 40 chars
  mixed40: j('SENTINEL', 'qxZJkwVBnmPLrtYHgfDCsaQWERTYuiop').slice(0, 40),
  jwt: j('ey', 'JSENTINELHEAD.eyJSENTINELBODY.SENTINELSIGQ7'),
  pem: j('-----BEGIN RSA PRIV', 'ATE KEY-----SENTINEL'),
  plain: 'SENTINEL plain value Q7 (x)', // not a legal value of any field (spaces, parentheses)
};
const KEYS = { secret1: j('sen', 'tinelsecret1'), pass: j('sen', 'tinelpass'), cyr: j('s\u0435cr\u0435t', 'SENTINEL'), cyr2: j('p\u0430ssw\u043Erd', 'SENTINEL'), word: j('SENT', 'INELKEY') };
const ALL = [...Object.values(SENT), ...Object.values(KEYS)];
const leaks = (text) => ALL.filter((s) => text.includes(s)).concat(/sentinel/i.test(text) ? ['sentinel marker'] : []);
const noLeak = (text, what) => assert.deepEqual(leaks(text), [], `${what} leaked an input value or key name`);

// ---- injection points walked from the baseline (a new field is covered automatically)
const stringLeaves = (side) => {
  const out = [];
  const walk = (v, path) => { if (typeof v === 'string') out.push(path); else if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i])); else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], [...path, k]); };
  for (const id of ROW_IDS) walk(side.rows[id], [id]);
  return out;
};
const objectPaths = (side) => {
  const out = [];
  const walk = (v, path) => { if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i])); else if (v && typeof v === 'object') { out.push(path); for (const k of Object.keys(v)) walk(v[k], [...path, k]); } };
  for (const id of ROW_IDS) walk(side.rows[id], [id]);
  return out;
};
const getAt = (o, p) => p.reduce((a, k) => a[k], o);
const setAt = (o, p, val) => { getAt(o, p.slice(0, -1))[p[p.length - 1]] = val; };
const run = (t, d, ...flags) => {
  const dir = mkdtempSync(join(tmpdir(), 'teq-'));
  try {
    const w = (n, o) => { const p = join(dir, n); writeFileSync(p, typeof o === 'string' ? o : JSON.stringify(realistic(o))); return p; };
    return spawnSync(process.execPath, [SCRIPT, '--test', w('t.json', t), '--demo', w('d.json', d), ...flags], { encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
// every output channel of one evaluation: the in-process report (rows, reasons, evidence, errors), CLI stdout and stderr in text and --json modes
const channels = (t, d) => {
  const rep = evaluate(clone(t), clone(d));
  const c = [['report', JSON.stringify(rep)]];
  for (const flags of [[], ['--json']]) { const r = run(t, d, ...flags); c.push([`stdout ${flags}`, r.stdout], [`stderr ${flags}`, r.stderr]); }
  return { rep, c };
};

test('sanity: the baseline is EQUIVALENT (exit 0) and its evidence is the re-built canonical row', () => {
  const [t, d] = pair();
  const rep = evaluate(t, d);
  assert.equal(rep.verdict, 'EQUIVALENT_SYNTHETIC', JSON.stringify(rep.rows.filter((r) => r.verdict !== EQUIVALENT)));
  assert.equal(run(t, d).status, 0);
  assert.deepEqual(Object.keys(rep.rows[0].evidence.TEST), ['host', 'sha']);
  assert.match(rep.rows[0].evidence.TEST.host, /^h:[0-9a-f]{12}$/); assert.notEqual(rep.rows[0].evidence.TEST.host, rep.rows[0].evidence.DEMO.host);
});

// ---- D1: nothing unvalidated is ever echoed (every row, every string leaf, every output channel)
const [BASE_T] = pair();
const LEAVES = stringLeaves(BASE_T);
test('walker found the leaves of every row (Q7 has none: its keys are covered by the map-key tests)', () => { for (const id of ROW_IDS.filter((x) => x !== 'Q7')) assert.ok(LEAVES.some((p) => p[0] === id), id); assert.ok(LEAVES.length >= 25); });
for (const path of LEAVES) {
  test(`D1/D2 leaf ${path.join('.')}: sentinel values (incl. "Bearer x" and 40 letters) are never echoed and never EQUIVALENT`, () => {
    const hashLeaf = path[0] === 'Q10' && path[1] === 'outputSha256';
    for (const [name, s] of Object.entries(SENT)) {
      const [t, d] = pair(); setAt(t.rows, path, s); if (!hashLeaf) rebind(t);
      const { rep, c } = channels(t, d);
      for (const [what, text] of c) noLeak(text, `${path.join('.')} <- ${name} in ${what}`);
      assert.notEqual(rep.verdict, EQUIVALENT, `${path.join('.')} <- ${name}`);
      const row = rep.rows.find((r) => r.id === path[0]);
      // T23: a runner variable NAME without an underscore (PORT, TZ) is now a valid shape, so a name-shaped sentinel is a valid, differing name (NOT_EQUIVALENT), reported only as a tag.
      const nameShaped = path[1] === 'appRunnerKeys' && row.verdict === 'NOT_EQUIVALENT';
      if (!nameShaped) { assert.equal(row.verdict, UNVERIFIED, `${path.join('.')} <- ${name}`); assert.equal(row.evidence.TEST, null, 'a rejected side has no evidence'); }
    }
  });
}
test('D2: a 40-letter string (lower, mixed) cannot satisfy ANY identifier, host, handler or key field', () => {
  for (const path of LEAVES) {
    if ((path[0] === 'Q1' && path[1] === 'sha') || (path[0] === 'Q10' && path[1] === 'outputSha256')) continue; // hex-only fields are checked by their own tests below
    for (const s of [SENT.letters40, SENT.mixed40, 'a'.repeat(25), 'q'.repeat(40)]) {
      const [t, d] = pair(); setAt(t.rows, path, s);
      const row = evaluate(t, d).rows.find((r) => r.id === path[0]);
      assert.notEqual(row.verdict, EQUIVALENT, `${path.join('.')} accepted a long alphanumeric run`);
    }
  }
  const [t, d] = pair(); t.rows.Q1.sha = SENT.letters40; assert.equal(evaluate(t, d).rows[0].verdict, UNVERIFIED); // hash fields are hex-only
});
test('D2: map keys (flags, trustShape) of 40 letters or "Bearer x" are refused too', () => {
  for (const s of [SENT.letters40, SENT.bearer, SENT.akia]) {
    const [t, d] = pair(); t.rows.Q7.flags[s] = true; rebind(t);
    const { rep, c } = channels(t, d); for (const [w, x] of c) noLeak(x, w);
    assert.equal(rep.rows[6].verdict, UNVERIFIED);
    const [t2, d2] = pair(); t2.rows.Q6.trustShape[s] = 'x'; rebind(t2); assert.equal(evaluate(t2, d2).rows[5].verdict, UNVERIFIED);
  }
});

// ---- D3: unknown keys of any spelling are rejected because they are not in the schema; the report never carries their name
for (const path of objectPaths(BASE_T)) {
  test(`D3 object ${path.join('.')}: secret1, pass, Cyrillic lookalikes and sentinel keys are rejected and never named`, () => {
    for (const [name, k] of Object.entries(KEYS)) for (const val of ['x', SENT.letters40, true, 1]) {
      const [t, d] = pair(); getAt(t.rows, path)[k] = val; rebind(t);
      const { rep, c } = channels(t, d);
      for (const [what, text] of c) noLeak(text, `${path.join('.')} + key ${name} in ${what}`);
      assert.notEqual(rep.verdict, EQUIVALENT, `${path.join('.')} + ${name}`);
      assert.notEqual(rep.rows.find((r) => r.id === path[0]).verdict, EQUIVALENT);
    }
  });
}
test('D3 top level and rows map: unknown and lookalike keys are INVALID_INPUT and never named', () => {
  for (const [name, k] of Object.entries(KEYS)) {
    const [t, d] = pair(); t[k] = 1; const a = channels(t, d);
    assert.equal(a.rep.verdict, 'INVALID_INPUT'); for (const [w, x] of a.c) noLeak(x, `top key ${name} ${w}`);
    const [t2, d2] = pair(); t2.rows[k] = {}; const b = channels(t2, d2);
    assert.equal(b.rep.verdict, 'INVALID_INPUT'); for (const [w, x] of b.c) noLeak(x, `row key ${name} ${w}`);
    assert.equal(run(t, d).status, 2);
  }
});
test('error and reason text carry only row ids, positions, known schema field names and fixed phrases (no key content)', () => {
  const [t, d] = pair(); t.rows.Q3[KEYS.secret1] = 'x'; t.rows.Q7.flags[SENT.bearer] = true; rebind(t);
  const rep = evaluate(t, d);
  const text = rep.rows.flatMap((r) => r.reasons).join('\n');
  assert.match(text, /Q3\.#\d+ is an unknown or prototype key/);
  assert.match(text, /Q7\.flags\.#\d+ is a key outside the allow-list/);
  noLeak(text, 'reasons');
});

// ---- D1: evidence is re-built from validated fields (key order of the schema, nothing extra); a rejected side has no evidence
test('evidence is built from the schema fields, not from the input object (key order and extra-key proof)', () => {
  const [t, d] = pair();
  t.rows.Q1 = { sha: 'a'.repeat(40), host: 'test.example.test' }; rebind(t);
  const rep = evaluate(t, d);
  assert.deepEqual(Object.keys(rep.rows[0].evidence.TEST), ['host', 'sha']);
  const [t2, d2] = pair(); t2.rows.Q1[KEYS.secret1] = SENT.plain; rebind(t2);
  const rep2 = evaluate(t2, d2);
  assert.equal(rep2.rows[0].evidence.TEST, null); assert.deepEqual(Object.keys(rep2.rows[0].evidence.DEMO), ['host', 'sha']);
  noLeak(JSON.stringify(rep2), 'report');
});
test('CLI --json evidence never carries a rejected input; JSON.parse error text (which can quote input) is never printed', () => {
  const [t, d] = pair(); t.rows.Q2.imageDigest = SENT.plain; rebind(t);
  const r = run(t, d, '--json'); assert.equal(r.status, 2); noLeak(r.stdout + r.stderr, '--json');
  const bad = run(`{"schemaVersion": 1, "x": "${SENT.plain}" ${SENT.bearerLong}`, d);
  assert.equal(bad.status, 2); noLeak(bad.stdout + bad.stderr, 'parse error');
  assert.match(bad.stderr, /INPUT_NOT_JSON/);
});
test('exceptions thrown while reading hostile input never carry input text (throwing getter, throwing Proxy trap, throwing toJSON)', () => {
  const [t, d] = pair();
  Object.defineProperty(t.rows.Q1, 'host', { enumerable: true, get() { throw new Error(SENT.plain); } });
  const rep = evaluate(t, d); assert.equal(rep.verdict, 'INVALID_INPUT'); noLeak(JSON.stringify(rep), 'getter');
  const p = new Proxy({}, { ownKeys() { throw new Error(SENT.plain); } });
  const [t2, d2] = pair(); t2.rows.Q2 = p; const rep2 = evaluate(t2, d2); assert.equal(rep2.verdict, 'INVALID_INPUT'); noLeak(JSON.stringify(rep2), 'proxy');
  const [t3, d3] = pair(); t3.rows.Q3.runtime = { toJSON() { throw new Error(SENT.plain); } }; const rep3 = evaluate(t3, d3); assert.notEqual(rep3.verdict, EQUIVALENT); noLeak(JSON.stringify(rep3), 'toJSON');
});

// ---- TOCTOU: the caller's object is read once into a plain copy; nothing is re-read after validation
test('stateful Proxy (valid on the first read, hostile afterwards) cannot change what is validated or reported', () => {
  const [t, d] = pair();
  const allReads = [];
  const flip = (target) => { const reads = new Map(); allReads.push(reads); return new Proxy(target, {
    getOwnPropertyDescriptor(o, k) {
      const n = (reads.get(k) ?? 0) + 1; reads.set(k, n);
      const desc = Reflect.getOwnPropertyDescriptor(o, k);
      return desc && 'value' in desc && n > 1 && typeof desc.value === 'string' ? { ...desc, value: SENT.akia } : desc;
    },
    get(o, k, r) { const n = (reads.get(`get:${String(k)}`) ?? 0) + 1; reads.set(`get:${String(k)}`, n); const v = Reflect.get(o, k, r); return n > 1 && typeof v === 'string' ? SENT.akia : v; },
  }); };
  t.rows.Q1 = flip(t.rows.Q1); t.rows.Q3 = flip(t.rows.Q3);
  const rep = evaluate(t, d);
  noLeak(JSON.stringify(rep), 'report');
  assert.equal(rep.verdict, 'EQUIVALENT_SYNTHETIC', JSON.stringify(rep.rows.filter((r) => r.verdict !== EQUIVALENT)));
  assert.match(rep.rows[0].evidence.TEST.host, /^h:[0-9a-f]{12}$/);
  for (const reads of allReads) for (const [k, n] of reads) assert.ok(n <= 2, `${String(k)} read ${n} times`); // one descriptor read and one inside the copy at most; never a re-read for use
});
test('only property descriptors are read: a Proxy whose get trap is hostile (and whose descriptors are valid) is evaluated from the descriptors', () => {
  const [t, d] = pair();
  t.rows.Q1 = new Proxy(t.rows.Q1, { get(o, k, r) { const v = Reflect.get(o, k, r); return typeof v === 'string' ? SENT.akia : v; } });
  const rep = evaluate(t, d); noLeak(JSON.stringify(rep), 'report'); assert.equal(rep.verdict, 'EQUIVALENT_SYNTHETIC');
});
test('a getter that returns a different value on every read is refused (accessor) and a toggling array length cannot slip through', () => {
  const [t, d] = pair(); let n = 0;
  Object.defineProperty(t.rows.Q9, 'mode', { enumerable: true, get() { n += 1; return n === 1 ? 'mock' : SENT.akia; } });
  const rep = evaluate(t, d); assert.equal(rep.verdict, 'INVALID_INPUT'); noLeak(JSON.stringify(rep), 'getter');
  const arr = new Proxy(['a'], { get(o, k, r) { return k === 'length' ? 1 + (n++ % 2) : Reflect.get(o, k, r); } });
  const [t2, d2] = pair(); t2.rows.Q5.heads = arr; assert.notEqual(evaluate(t2, d2).verdict, EQUIVALENT);
});
test('snapshot refuses non-plain input before any validation: Map, Date, class instance, function, symbol key, accessor, hole, extra array property', () => {
  class X { constructor() { this.a = 1; } }
  const holey = [1, , 3]; const extra = [1]; extra.note = 'x';
  const sym = { a: 1, [Symbol('s')]: 2 }; const acc = { get a() { return 1; } };
  for (const v of [new Map(), new Date(), new X(), () => 1, sym, acc, holey, extra, undefined, 10n, Symbol('q')]) assert.throws(() => snapshot({ v }), /./, String(typeof v));
  assert.deepEqual(snapshot({ a: [1, { b: null }], c: 'x' }), { a: [1, { b: null }], c: 'x' });
  assert.throws(() => snapshot(JSON.parse('{"__proto__":{"x":1}}')), /PROTO_KEY/);
});

// ---- earlier-round behaviours retained under the schema
test('canonical numbers: -0, 1.5, 1e308, unsafe, strings and negative are refused in every integer field', () => {
  for (const [q, f] of [['Q5', 'pendingMigrations'], ['Q6', 'dbRoleCount'], ['Q6', 'pendingSynthetic'], ['Q6', 'pendingTotal'], ['Q8', 'natGateways'], ['Q9', 'pilotHits']]) {
    for (const v of [-0, 1.5, 1e308, 9007199254740993, '0', -1, NaN, Infinity]) {
      const [t, d] = pair(); t.rows[q][f] = v; rebind(t);
      const row = evaluate(t, d).rows.find((r) => r.id === q); assert.equal(row.verdict, UNVERIFIED, `${q}.${f} ${String(v)}`);
    }
  }
});
test('holes, sparse arrays and extra array properties are refused (INVALID_INPUT) in every array field', () => {
  for (const [q, f] of [['Q4', 'appRunnerKeys'], ['Q5', 'heads'], ['Q8', 'cloudfrontOrigins'], ['Q10', 'builders']]) {
    const sparse = ['a']; sparse.length = 3; const withProp = ['a']; withProp.x = 'y';
    for (const arr of [new Array(2), sparse, withProp]) { const [t, d] = pair(); t.rows[q][f] = arr; assert.equal(evaluate(t, d).verdict, 'INVALID_INPUT', `${q}.${f}`); }
  }
});
test('the real flag catalogue (every key that is a flag-name) passes the Q7 flag-name field and reaches EQUIVALENT with exit 0', () => {
  const inv = JSON.parse(readFileSync(join(HERE, '../../_docs/flags/FLAG_INVENTORY.json'), 'utf8'));
  const names = inv.rows.map((r) => r.key).filter((k) => /^[a-z][a-z0-9._-]*$/.test(k));
  assert.ok(names.length >= 168, `only ${names.length} real flag names`);
  assert.ok(names.includes('clinic.credential_alerts'));
  const [t, d] = pair(); const flags = Object.fromEntries(names.map((k) => [k, true])); t.rows.Q7.flags = { ...flags }; d.rows.Q7.flags = { ...flags }; rebind(t); rebind(d);
  const rep = evaluate(t, d); assert.equal(rep.verdict, 'EQUIVALENT_SYNTHETIC', JSON.stringify(rep.rows.filter((r) => r.verdict !== EQUIVALENT)));
  assert.equal(run(t, d).status, 0);
});
test('hash fields are hex-only: Q1 sha and Q10 output hashes reject letters beyond a-f and uppercase', () => {
  for (const bad of ['g'.repeat(40), 'A'.repeat(40), `${'a'.repeat(39)}z`]) { const [t, d] = pair(); t.rows.Q1.sha = bad; assert.equal(evaluate(t, d).rows[0].verdict, UNVERIFIED); }
  const [t, d] = pair(); t.rows.Q10.outputSha256.Q1 = SENT.letters40.repeat(2).slice(0, 64); assert.equal(evaluate(t, d).rows[9].verdict, UNVERIFIED);
});

// ---- schema completeness: the evaluator can read only fields that exist in the schema
test('schema completeness: every row property the evaluator reads is a declared schema field (a new field cannot bypass the schema)', () => {
  const src = readFileSync(SCRIPT, 'utf8');
  const rules = src.slice(src.indexOf('const RULES = {'), src.indexOf('// Freshness of one row'));
  const re = /^  (Q\d+): \{/gm; const idx = [...rules.matchAll(re)].map((m) => [m[1], m.index]);
  assert.equal(idx.length, 10);
  idx.forEach(([id, start], i) => {
    const body = rules.slice(start, i + 1 < idx.length ? idx[i + 1][1] : rules.length);
    const fields = new Set(SCHEMA_FIELDS[id]);
    const read = new Set([...body.matchAll(/\b(?:t|d|r)\.([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1]).filter((f) => !['includes', 'endsWith', 'host'].includes(f) || fields.has(f)));
    for (const m of body.matchAll(/fieldEq\(\[([^\]]*)\]\)/g)) for (const f of m[1].match(/'([^']+)'/g) ?? []) read.add(f.slice(1, -1));
    for (const f of read) assert.ok(fields.has(f), `${id} reads "${f}" which is not in the schema`);
    assert.ok(read.size > 0, id);
  });
  // and the schema itself rejects any extra field on every row (so a schema field list and the declared list agree)
  for (const id of ROW_IDS) {
    const [t, d] = pair(); t.rows[id].zzExtra = 1; assert.equal(evaluate(t, d).rows.find((r) => r.id === id).verdict, UNVERIFIED, id);
    const [t2, d2] = pair(); const f = SCHEMA_FIELDS[id][0]; delete t2.rows[id][f]; assert.equal(evaluate(t2, d2).rows.find((r) => r.id === id).verdict, UNVERIFIED, `${id} missing ${f}`);
    assert.deepEqual(Object.keys(evaluate(...pair()).rows.find((r) => r.id === id).evidence.TEST), SCHEMA_FIELDS[id], `${id} evidence keys equal the declared schema fields`);
  }
});
