// Table-driven adversarial test for the S04 / C12 equivalence tool: the SAME hostile-value set is applied to EVERY leaf field and
// EVERY map key of EVERY row Q1..Q10 (TEST side only, DEMO side only, and both sides), and no case may yield EQUIVALENT.
// The field list is walked from the baseline rows (not copied from the tool), so a new field is covered automatically.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rowDigest, ROW_IDS, EQUIVALENT, FLAG_NAMES } from './test-env-equivalence.mjs';
import { evaluate } from './test-env-equivalence.fixture.mjs'; // the fixture's evaluate passes the per-call allowSynthetic option (library tests only)
import './test-env-equivalence.fixture.mjs'; // switches the synthetic-placeholder guard off in this test process (CLI subprocesses keep it on)
const ALL_FLAGS = Object.fromEntries(FLAG_NAMES.map((k) => [k, true])); // Q7 requires the COMPLETE inventory flag set (review 184/185 D1)

const H = (c) => c.repeat(64);
const baseRows = () => ({
  Q1: { host: 'h.example.test', sha: 'a'.repeat(40) },
  Q2: { imageDigest: `sha256:${H('b')}` },
  Q3: { handler: 'index.handler', codeSha256: `${'A'.repeat(43)}=`, runtime: 'nodejs22.x' },
  Q4: { seedVariables: { SEED_TARGET_ENV: 'test', SEED_ALLOWED_OPERATIONS: 'seed,reset', DEMO_SEED_ALLOWED: 'true', MODE: 'mock', KIORLY_ENV: 'test', ENV_TAG: 'test' }, appRunnerKeys: ['APP_A', 'APP_B'] },
  Q5: { heads: ['20261201_a', '20261215_b'], pendingMigrations: 0 },
  Q6: { trustShape: { statementCount: 1, effect: 'allow', action: 'sts:AssumeRole', principalType: 'aws', principalCount: 1, wildcardPrincipal: false, conditionCount: 1, sessionNameConstrained: true, mfaRequired: false }, dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
  Q7: { flags: { ...ALL_FLAGS }, launchLockedUnchanged: true },
  Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['origin.example.test'] },
  Q9: { pilotHits: 0, mode: 'mock' },
  Q10: { reviewer: 'indep-reviewer', builders: ['builder-a'], coordinatorDecision: 'RECORDED', outputSha256: Object.fromEntries(ROW_IDS.slice(0, 9).map((k) => [k, H('c')])) },
});
let skipKey = null; // the Q10 hash key under mutation: never re-bound, so the hostile value reaches the tool
const bind = (rows) => { for (const k of ROW_IDS.slice(0, 9)) if (k !== skipKey && rows[k] !== null && typeof rows[k] === 'object' && rows.Q10 && typeof rows.Q10 === 'object' && rows.Q10.outputSha256 && typeof rows.Q10.outputSha256 === 'object') rows.Q10.outputSha256[k] = rowDigest(rows[k]); return rows; };
const mkSide = (env) => { const r = baseRows(); r.Q1.host = env === 'TEST' ? 'test.example.test' : 'demo.example.test'; for (const k of ROW_IDS) r[k].capturedAt = new Date().toISOString(); return { schemaVersion: 1, environment: env, rows: bind(r) }; };
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---- the hostile value set
const DELETE = Symbol('delete');
const full = (s) => [...s].map((c) => (c >= '!' && c <= '~' ? String.fromCodePoint(c.codePointAt(0) + 0xfee0) : c)).join('');
const swap = (s) => [...s].map((c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())).join('');
const pct = (s) => [...s].map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join('');
const mid = (s, ins) => (s.length > 1 ? s.slice(0, 1) + ins + s.slice(1) : s + ins);
const stringHostiles = (v) => [
  ['missing', DELETE], ['null', null], ['number', 1], ['boolean', true], ['object', {}], ['array', []], ['empty', ''], ['blank', ' '],
  ['padded', ` ${v} `], ['trailing-newline', `${v}\n`], ['mixed-case', swap(v)], ['fullwidth', full(v)], ['percent-encoded', pct(v)],
  ['zero-width', mid(v, '\u200b')], ['soft-hyphen', mid(v, '\u00ad')], ['bidi', mid(v, '\u202e')], ['control', mid(v, '\u0000')],
  ['huge', 'a'.repeat(100000)], ['nbsp-padded', `\u00a0${v}`],
];
const intHostiles = () => [
  ['missing', DELETE], ['null', null], ['string', '1'], ['boolean', true], ['object', {}], ['array', []], ['empty', ''], ['negative', -1],
  ['fraction', 1.5], ['huge', 1e308], ['unsafe', 9007199254740993], ['padded-string', ' 1 '],
];
const boolHostiles = () => [
  ['missing', DELETE], ['null', null], ['string', 'true'], ['one', 1], ['zero', 0], ['object', {}], ['array', []], ['empty', ''], ['padded-string', ' true '],
];
const hostilesFor = (v) => (typeof v === 'string' ? stringHostiles(v) : typeof v === 'boolean' ? boolHostiles() : intHostiles());

// ---- walk the baseline rows into leaf paths, map keys and array paths
const leaves = []; const mapKeys = []; const arrays = []; const objects = [];
const walk = (v, path) => {
  if (Array.isArray(v)) { arrays.push(path); v.forEach((x, i) => walk(x, [...path, i])); }
  else if (v !== null && typeof v === 'object') { objects.push(path); for (const k of Object.keys(v)) { if (path.length >= 1 && (typeof v[k] !== 'object' || Array.isArray(v[k])) && path.length >= 2) mapKeys.push([...path, k]); walk(v[k], [...path, k]); } }
  else leaves.push(path);
};
const baseline = baseRows();
for (const id of ROW_IDS) walk(baseline[id], [id]);
const getAt = (o, p) => p.reduce((a, k) => a[k], o);
const label = (p) => p.join('.');

// case-sensitive leaves: the same upper/mixed-case value on BOTH sides is a legitimate equal value, not a bypass
const CASE_SENSITIVE = new Set(['Q3.handler', 'Q3.codeSha256', 'Q4.appRunnerKeys.0', 'Q4.appRunnerKeys.1']);

// optional entries: removing one from BOTH sides leaves two equal, valid, shorter values (a legitimate EQUIVALENT)
const OPTIONAL = new Set(['Q4.seedVariables.DEMO_SEED_ALLOWED']);
const apply = (side, path, val) => {
  const parent = getAt(side.rows, path.slice(0, -1)); const key = path[path.length - 1];
  if (val === DELETE) { if (Array.isArray(parent)) parent.splice(key, 1); else delete parent[key]; } else parent[key] = val;
};
const rebind = (side) => { bind(side.rows); return side; };
const verdictOfRow = (rep, id) => rep.rows.find((r) => r.id === id)?.verdict;
const check = (mutate, rowId, tag, exemptBoth = false, hashKey = null) => {
  for (const mode of ['test-only', 'demo-only', 'both']) {
    if (mode === 'both' && exemptBoth) continue;
    skipKey = null; const t = mkSide('TEST'); const d = mkSide('DEMO');
    skipKey = hashKey;
    if (mode !== 'demo-only') mutate(t);
    if (mode !== 'test-only') mutate(d);
    const rep = evaluate(rebind(clone(t)), rebind(clone(d)));
    skipKey = null;
    assert.notEqual(rep.verdict, EQUIVALENT, `${tag} [${mode}] overall`);
    if (rep.rows.length && rep.verdict !== 'INVALID_INPUT') assert.notEqual(verdictOfRow(rep, rowId), EQUIVALENT, `${tag} [${mode}] row ${rowId}`);
  }
};
const rawEval = (t, d) => evaluate(JSON.parse(JSON.stringify(t)), JSON.parse(JSON.stringify(d)));

test('sanity: the baseline pair is EQUIVALENT and the walker found every leaf of every row', () => {
  assert.equal(evaluate(mkSide('TEST'), mkSide('DEMO')).verdict, 'EQUIVALENT_SYNTHETIC');
  assert.ok(leaves.length >= 38, `leaves ${leaves.length}`);
  for (const id of ROW_IDS) assert.ok(leaves.some((p) => p[0] === id), `no leaf for ${id}`);
});

for (const path of leaves) {
  test(`leaf ${label(path)}: no hostile value can yield EQUIVALENT`, () => {
    const v = getAt(baseline, path);
    for (const [name, h] of hostilesFor(v)) {
      if (h !== DELETE && JSON.stringify(h) === JSON.stringify(v)) continue;
      const optionalEntry = name === 'missing' && (typeof path[path.length - 1] === 'number' || OPTIONAL.has(label(path)));
      const hashKey = path[0] === 'Q10' && path[1] === 'outputSha256' ? path[2] : null;
      check((side) => apply(side, path, h), path[0], `${label(path)} <- ${name}`, (name === 'mixed-case' && CASE_SENSITIVE.has(label(path))) || optionalEntry, hashKey);
    }
  });
}

for (const path of mapKeys) {
  test(`map key ${label(path)}: no hostile key can yield EQUIVALENT`, () => {
    const key = path[path.length - 1];
    for (const [name, nk] of stringHostiles(key)) {
      if (typeof nk !== 'string' || nk === key) continue;
      check((side) => { const p = getAt(side.rows, path.slice(0, -1)); const val = p[key]; delete p[key]; p[nk] = val; }, path[0], `key ${label(path)} -> ${name}`);
    }
  });
}

for (const path of arrays) {
  test(`array ${label(path)}: empty, wrong type, huge and missing never EQUIVALENT`, () => {
    for (const [name, h] of [['missing', DELETE], ['null', null], ['string', 'x'], ['object', {}], ['empty', []], ['huge', Array.from({ length: 100000 }, () => 'a')], ['non-string-items', [1, 2]]]) {
      check((side) => apply(side, path, h), path[0], `${label(path)} <- ${name}`);
    }
  });
}

for (const id of ROW_IDS) {
  test(`row ${id}: non-object rows, unknown keys and prototype keys never EQUIVALENT`, () => {
    for (const [name, h] of [['null', null], ['array', []], ['string', 'x'], ['number', 1], ['empty', {}]]) check((side) => { side.rows[id] = h; }, id, `${id} <- ${name}`);
    for (const k of ['extra', 'constructor', 'prototype', '__proto__', 'Extra\u200b']) {
      check((side) => { Object.defineProperty(side.rows[id], k, { value: 1, enumerable: true, configurable: true, writable: true }); }, id, `${id} + key ${k}`);
    }
  });
}
for (const path of objects.filter((p) => p.length === 2)) {
  test(`nested object ${label(path)}: unknown and prototype keys never EQUIVALENT`, () => {
    for (const k of ['extra', 'constructor', '__proto__', 'toString']) {
      check((side) => { Object.defineProperty(getAt(side.rows, path), k, { value: 'x', enumerable: true, configurable: true, writable: true }); }, path[0], `${label(path)} + ${k}`);
    }
  });
}

test('top level: schemaVersion, environment, extra keys and unknown rows are all refused', () => {
  const ok = () => [mkSide('TEST'), mkSide('DEMO')];
  for (const v of [undefined, null, 0, 2, '1', true, 1.0000001, [1]]) { const [t, d] = ok(); if (v === undefined) delete t.schemaVersion; else t.schemaVersion = v; assert.notEqual(rawEval(t, d).verdict, EQUIVALENT, `schemaVersion ${String(v)}`); }
  for (const v of [undefined, null, 'test', ' TEST', 'TEST ', 'ＴＥＳＴ', 'TEST\u200b', 'DEMO', 1, {}]) { const [t, d] = ok(); if (v === undefined) delete t.environment; else t.environment = v; assert.notEqual(rawEval(t, d).verdict, EQUIVALENT, `environment ${String(v)}`); }
  for (const v of [undefined, null, [], 'x', 1]) { const [t, d] = ok(); if (v === undefined) delete t.rows; else t.rows = v; assert.notEqual(rawEval(t, d).verdict, EQUIVALENT, `rows ${String(v)}`); }
  for (const k of ['extra', '__proto__', 'constructor']) { const [t, d] = ok(); Object.defineProperty(t, k, { value: 1, enumerable: true, configurable: true, writable: true }); assert.notEqual(rawEval(t, d).verdict, EQUIVALENT, `top key ${k}`); }
  for (const k of ['Q11', 'q1', 'Q1 ', 'Ｑ1', '__proto__', 'constructor']) { const [t, d] = ok(); Object.defineProperty(t.rows, k, { value: {}, enumerable: true, configurable: true, writable: true }); assert.notEqual(rawEval(t, d).verdict, EQUIVALENT, `row key ${k}`); }
});

test('depth bomb never throws: a 20000-deep value is a controlled non-EQUIVALENT result', () => {
  const [t, d] = [mkSide('TEST'), mkSide('DEMO')];
  let deep = 'x'; for (let i = 0; i < 20000; i++) deep = { a: deep };
  t.rows.Q3.handler = deep;
  const rep = evaluate(t, d);
  assert.notEqual(rep.verdict, EQUIVALENT);
});

// ---- round 4 (reviews 148/149): Q7 lock-up on real flag names, sparse arrays, negative zero.
import { readFileSync as _rf } from 'node:fs';
import { fileURLToPath as _fu } from 'node:url';
import { dirname as _dn, join as _jn } from 'node:path';
import _t from 'node:test';
import _a from 'node:assert/strict';
import { rowDigest as _rd, ROW_IDS as _R, EQUIVALENT as _EQ } from './test-env-equivalence.mjs';
import { evaluate as _ev } from './test-env-equivalence.fixture.mjs';
const _hex = (c) => c.repeat(64);
const _mk = (env, extra = {}) => {
  const r = {
    Q1: { host: env === 'TEST' ? 'test.example.test' : 'demo.example.test', sha: 'a'.repeat(40) },
    Q2: { imageDigest: `sha256:${_hex('b')}` },
    Q3: { handler: 'index.handler', codeSha256: `${'A'.repeat(43)}=`, runtime: 'nodejs22.x' },
    Q4: { seedVariables: { SEED_TARGET_ENV: 'test', SEED_ALLOWED_OPERATIONS: 'seed,reset', DEMO_SEED_ALLOWED: 'true', MODE: 'mock', KIORLY_ENV: 'test', ENV_TAG: 'test' }, appRunnerKeys: ['APP_A'] },
    Q5: { heads: ['20261201_a'], pendingMigrations: 0 },
    Q6: { trustShape: { statementCount: 1, effect: 'allow', action: 'sts:AssumeRole', principalType: 'aws', principalCount: 1, wildcardPrincipal: false, conditionCount: 1, sessionNameConstrained: true, mfaRequired: false }, dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
    Q7: { flags: { ...ALL_FLAGS }, launchLockedUnchanged: true },
    Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['o.example.test'] },
    Q9: { pilotHits: 0, mode: 'mock' },
    Q10: { reviewer: 'indep', builders: ['builder-b'], coordinatorDecision: 'RECORDED', outputSha256: {} },
    ...extra,
  };
  for (const k of _R) if (r[k] && typeof r[k] === 'object') r[k].capturedAt = new Date().toISOString();
  for (const k of _R.slice(0, 9)) r.Q10.outputSha256[k] = _rd(r[k]);
  return { schemaVersion: 1, environment: env, rows: r };
};
const _rebind = (s) => { for (const k of _R.slice(0, 9)) s.rows.Q10.outputSha256[k] = _rd(s.rows[k]); return s; };
const _realFlags = () => {
  const inv = JSON.parse(_rf(_jn(_dn(_fu(import.meta.url)), '../../_docs/flags/FLAG_INVENTORY.json'), 'utf8'));
  return Object.fromEntries(inv.rows.map((r) => r.key).filter((k) => /^[a-z][a-z0-9._-]*$/.test(k)).map((k) => [k, true]));
};

_t('Q7 real flag catalogue names (incl. credential_*) reach EQUIVALENT with exit-0 path; not INVALID_INPUT', () => {
  const flags = _realFlags();
  _a.ok(Object.keys(flags).includes('clinic.credential_alerts'));
  _a.ok(Object.keys(flags).length > 100);
  const t = _mk('TEST'); const d = _mk('DEMO');
  t.rows.Q7.flags = { ...flags }; d.rows.Q7.flags = { ...flags }; _rebind(t); _rebind(d);
  const rep = _ev(t, d);
  _a.equal(rep.verdict, 'EQUIVALENT_SYNTHETIC', JSON.stringify(rep.errors) + JSON.stringify(rep.rows.filter((r) => r.verdict !== _EQ)));
});
_t('sparse arrays are refused: new Array(2) heads, holes in every array field', () => {
  const holey = (n) => new Array(n);
  const partial = ['a']; partial.length = 3; // [ 'a', <2 empty> ]
  const cases = [['Q5', 'heads'], ['Q4', 'appRunnerKeys'], ['Q8', 'cloudfrontOrigins'], ['Q10', 'builders']];
  for (const [q, f] of cases) for (const arr of [holey(2), partial]) {
    const t = _mk('TEST'); const d = _mk('DEMO');
    t.rows[q][f] = arr; d.rows[q][f] = arr; _rebind(t); _rebind(d);
    const rep = _ev(t, d);
    _a.notEqual(rep.verdict, _EQ, `${q}.${f}`);
  }
  const t = _mk('TEST'); const d = _mk('DEMO'); t.rows.Q5.heads = holey(2); d.rows.Q5.heads = holey(2);
  _a.notEqual(_ev(t, d).verdict, _EQ);
});
_t('negative zero is refused in every integer field', () => {
  for (const [q, f] of [['Q5', 'pendingMigrations'], ['Q6', 'pendingSynthetic'], ['Q6', 'pendingTotal'], ['Q8', 'natGateways'], ['Q9', 'pilotHits']]) {
    const t = _mk('TEST'); const d = _mk('DEMO'); t.rows[q][f] = -0; _rebind(t); _rebind(d);
    _a.notEqual(_ev(t, d).verdict, _EQ, `${q}.${f}`);
    _a.equal(_ev(t, d).rows.find((r) => r.id === q).verdict, 'UNVERIFIED', `${q}.${f}`);
  }
});
