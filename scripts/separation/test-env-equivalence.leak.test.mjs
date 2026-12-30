// S04 / C12 equivalence tool: OUTPUT INVARIANT (written first, property / fuzz style). FIXTURE_TESTED, synthetic data, no AWS.
// Invariant: no input-derived free text ever appears in any output (stdout, stderr, --json, errors) on ANY exit path. Every printed value is
// (1) a number or boolean, (2) an element of a fixed vocabulary defined in the script, or (3) a short keyed digest tag.
// Method: every 4-character window of every input string value and key (a substring of length >= 4 contains a 4-window) must be absent from
// the output unless the window also occurs in the tool's own source text (the fixed vocabulary lives there) or in a digest tag.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from './test-env-equivalence.mjs';
import './test-env-equivalence.fixture.mjs'; // switches the synthetic-placeholder guard off in this test process (CLI subprocesses keep it on)
const ALL_FLAGS = Object.fromEntries(T.FLAG_NAMES.map((k) => [k, true])); // Q7 requires the COMPLETE inventory flag set (review 184/185 D1)

const { ROW_IDS, rowDigest } = T;
import { evaluate } from './test-env-equivalence.fixture.mjs';
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'test-env-equivalence.mjs');
const NEW = typeof T.CAPTURED_AT_KEY === 'string'; // freshness-aware contract present
const SRC_GRAMS = (() => { const s = `${readFileSync(SCRIPT, 'utf8')}\n${T.FLAG_NAMES.join('\n')}`; const g = new Set(); for (let i = 0; i + 4 <= s.length; i++) g.add(s.slice(i, i + 4)); return g; })();
const text = (rep) => (typeof T.renderText === 'function' ? T.renderText(rep) : '');
const render = (rep) => `${JSON.stringify(rep)}\n${text(rep)}\n${typeof T.renderJson === 'function' ? T.renderJson(rep) : ''}`;

// ---- deterministic pseudo random (adversarial list is reproducible) and a per-run random canary
const prng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = prng(20261230);
const word = (n, alpha = 'QWXZJKVPMHGBYTRSLN') => Array.from({ length: n }, () => alpha[Math.floor(R() * alpha.length)]).join('');
const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(R() * 16)]).join('');
const lc = (n) => word(n, 'qwxzjkvpmhgbytrsln');
const SEPS = ['-', '_', '.', ':', '/', ' '];
const ADV = [
  ...SEPS.map((s) => [word(8), word(8), word(8)].join(s)), ...SEPS.map((s) => [lc(6), lc(6), lc(6), lc(6)].join(s)),
  `${word(20)}==`, `${word(30)}+${word(10)}/${word(8)}=`, `eyJ${word(12)}.eyJ${word(18)}.${word(22)}`, `AKIA${word(16)}`, `Bearer ${word(24)}`, `bearer\t${word(24)}`,
  `ѕесгеt${word(10)}`, `ｓｅｃｒｅｔ${word(8)}`, `\u0430${word(12)}\u0435${word(12)}`, word(40), word(40, 'abcdefghijklmnopqrstuvwxyzQWXZ0123456789'),
  `https://${lc(6)}:${lc(8)}@${lc(6)}.example.test/${lc(6)}?k=${word(10)}&t=${word(10)}#${word(6)}`, `?${lc(5)}=${word(12)}&${lc(5)}=${word(12)}`,
  '__proto__', 'constructor', 'prototype', `${word(10)}\u0000${word(10)}`, `${word(6)}\u200b${word(6)}`, `${word(6)}\u202e${word(6)}`, `%${hex(2)}${word(8)}%${hex(2)}`, `${lc(6)}%2F${lc(6)}%3A${lc(6)}`,
  `-----BEGIN ${word(7)}-----${word(30)}`, `ghp_${word(30)}`, `${word(5)}=${word(12)}`, `{"${lc(6)}":"${word(12)}"}`, `<script>${word(10)}</script>`, `${word(12)}\n${word(12)}`,
  'Q'.repeat(70000), `${word(6)}`.repeat(9000),
];
const CANARY = `zq${randomBytes(9).toString('hex').replace(/[0-9]/g, (d) => 'ghjkmnpqrs'[d])}`; // letters only, unique per run

// ---- fixture (same row shapes the tool accepts)
const H = (c) => c.repeat(64);
const NOW = Date.now();
const iso = (ms = NOW) => new Date(ms).toISOString();
const TRUST = { statementCount: 1, effect: 'allow', action: 'sts:AssumeRole', principalType: 'aws', principalCount: 1, wildcardPrincipal: false, conditionCount: 1, sessionNameConstrained: true, mfaRequired: false };
const baseRows = () => ({
  Q1: { host: 'h.example.test', sha: 'a'.repeat(40) },
  Q2: { imageDigest: `sha256:${H('b')}` },
  Q3: { handler: 'index.handler', codeSha256: `${'A'.repeat(43)}=`, runtime: 'nodejs22.x' },
  Q4: { seedVariables: { SEED_TARGET_ENV: 'test', SEED_ALLOWED_OPERATIONS: 'seed,reset', DEMO_SEED_ALLOWED: 'true', MODE: 'mock', KIORLY_ENV: 'test', ENV_TAG: 'test' }, appRunnerKeys: ['APP_A', 'APP_B'] },
  Q5: { heads: ['20261201_a', '20261215_b'], pendingMigrations: 0 },
  Q6: { trustShape: NEW ? { ...TRUST } : 'sso', dbRoleCount: 4, reviewerExists: false, applicantStatus: 'PENDING', pendingSynthetic: 1, pendingTotal: 1 },
  Q7: { flags: { ...ALL_FLAGS }, launchLockedUnchanged: true },
  Q8: { engine: 'postgres', engineVersion: '16.4', instanceClass: 'db.t4g.micro', natGateways: 0, cloudfrontOrigins: ['origin.example.test'] },
  Q9: { pilotHits: 0, mode: 'mock' },
  Q10: { reviewer: 'indep-reviewer', builders: ['builder-a'], coordinatorDecision: 'RECORDED', outputSha256: Object.fromEntries(ROW_IDS.slice(0, 9).map((k) => [k, H('c')])) },
});
const bind = (r) => { for (const k of ROW_IDS.slice(0, 9)) r.Q10.outputSha256[k] = rowDigest(r[k]); return r; };
const side = (environment) => {
  const r = baseRows(); r.Q1.host = environment === 'TEST' ? 'test.example.test' : 'demo.example.test';
  if (NEW) for (const k of ROW_IDS) r[k][T.CAPTURED_AT_KEY] = iso();
  bind(r); // the digest covers capturedAt, so bind after stamping
  return { schemaVersion: 1, environment, rows: r };
};
const pair = () => [side('TEST'), side('DEMO')];

// ---- leak detector
const grams = (s) => { const g = new Set(); for (let i = 0; i + 4 <= s.length; i++) g.add(s.slice(i, i + 4)); return g; };
const stripTags = (o) => o.replace(/\bh:[0-9a-f]{12}\b/g, ' ');
const leakOf = (inputs, output) => {
  const out = grams(stripTags(output));
  for (let n = 0; n < inputs.length; n++) for (const g of grams(inputs[n])) if (!SRC_GRAMS.has(g) && out.has(g)) return { n, gram: g };
  return null;
};
const noLeak = (inputs, output, label) => { const l = leakOf(inputs, output); assert.equal(l, null, `${label}: input #${l?.n} window ${JSON.stringify(l?.gram)} leaked into output`); };
// every string leaf and every key of a value
const strings = (v, acc = []) => { if (typeof v === 'string') acc.push(v); else if (Array.isArray(v)) v.forEach((x) => strings(x, acc)); else if (v && typeof v === 'object') for (const k of Object.keys(v)) { acc.push(k); strings(v[k], acc); } return acc; };
// all string-leaf paths of a side
const paths = (v, p = [], acc = []) => { if (typeof v === 'string') acc.push(p); else if (Array.isArray(v)) v.forEach((x, i) => paths(x, [...p, i], acc)); else if (v && typeof v === 'object') for (const k of Object.keys(v)) paths(v[k], [...p, k], acc); return acc; };
const setAt = (o, p, val) => { let c = o; for (let i = 0; i < p.length - 1; i++) c = c[p[i]]; c[p[p.length - 1]] = val; };
const rebind = (s) => { for (const k of ROW_IDS.slice(0, 9)) if (s.rows[k]) s.rows.Q10.outputSha256[k] = rowDigest(s.rows[k]); };

test('L0: the baseline pair is accepted (the fixture itself is valid)', { skip: !NEW }, () => {
  assert.equal(evaluate(...pair()).verdict, 'EQUIVALENT_SYNTHETIC');
});

test('L1: adversarial string in EVERY string slot of either side never appears in any output form', () => {
  const [t0, d0] = pair(); const slots = [['t', paths(t0)], ['d', paths(d0)]];
  let runs = 0;
  for (const [which, ps] of slots) for (const p of ps) for (const adv of ADV) {
    if (adv.length > 5000 && runs % 7 !== 0) { runs++; continue; } // huge inputs on a sample of slots (cost)
    const [t, d] = pair(); setAt(which === 't' ? t : d, p, adv); if (p[1] !== 'Q10') rebind(which === 't' ? t : d);
    const rep = evaluate(t, d); runs++;
    noLeak([adv], render(rep), `slot ${which}:${p.join('.')}`);
  }
  assert.ok(runs > 1500);
});

test('L2: adversarial KEYS (smuggled into every object, top level, rows) never appear in any output form', () => {
  const [t0] = pair();
  const objPaths = [[], ['rows'], ...ROW_IDS.map((k) => ['rows', k]), ['rows', 'Q4', 'seedVariables'], ['rows', 'Q6', 'trustShape'], ['rows', 'Q7', 'flags'], ['rows', 'Q10', 'outputSha256']];
  for (const p of objPaths) for (const adv of ADV.filter((a) => a.length < 5000)) {
    const [t, d] = pair(); let o = t; for (const k of p) o = o[k];
    if (o === undefined || typeof o !== 'object') continue;
    Object.defineProperty(o, adv, { value: 'x', enumerable: true, configurable: true, writable: true });
    noLeak([adv], render(evaluate(t, d)), `key at ${p.join('.') || '$'}`);
    noLeak([adv], render(evaluate(d, t)), `key at ${p.join('.') || '$'} swapped`);
  }
  assert.ok(t0);
});

// Shape-compliant secrets: values that PASS the field pattern (the earlier rounds leaked exactly these).
const U = (s) => s.toUpperCase();
const compliant = (m) => [
  ['rows.Q1.host', `${m.slice(0, 8)}-${m.slice(8, 14)}.example.test`], ['rows.Q1.sha', hexOf(m)],
  ['rows.Q3.handler', `${m.slice(0, 6)}_${m.slice(6, 12)}/${m.slice(12, 16)}.H${m.slice(16)}`],
  ['rows.Q4.seedVariables.DEMO_SEED_ALLOWED', `${m.slice(0, 7)}.${m.slice(7, 14)}:${m.slice(14)}`], ['rows.Q4.appRunnerKeys.0', `${U(m.slice(0, 6))}_${U(m.slice(6, 12))}_${U(m.slice(12))}`],
  ['rows.Q5.heads.0', `20261201_${m.slice(0, 5)}_${m.slice(5, 10)}_${m.slice(10)}`], ['rows.Q8.instanceClass', `db.${m.slice(0, 6)}.${m.slice(6, 12)}`], ['rows.Q8.cloudfrontOrigins.0', `${m.slice(0, 8)}-${m.slice(8)}.example.test`],
  ['rows.Q10.reviewer', `${m.slice(0, 6)}-${m.slice(6, 12)}-${m.slice(12)}`], ['rows.Q10.builders.0', `${m.slice(0, 6)}-${m.slice(6, 12)}-${m.slice(12)}`],
];
const hexOf = (m) => Array.from(m).map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').padEnd(40, 'a').slice(0, 40);
const setPath = (s, dotted, val) => { const p = dotted.split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : x)); setAt(s, p, val); };

test('L3: shape-compliant (separator-split) secrets in every slot, both sides: never echoed raw', () => {
  let n = 0;
  for (let rep = 0; rep < 12; rep++) {
    const m = lc(18);
    for (const side0 of ['t', 'd']) for (const [dotted, val] of compliant(m)) {
      const [t, d] = pair(); const target = side0 === 't' ? t : d; setPath(target, dotted, val); rebind(target);
      noLeak([val, m], render(evaluate(t, d)), `compliant ${side0}:${dotted}`); n++;
    }
  }
  assert.ok(n >= 240);
});

test('L4: canary: a unique random marker injected into every string field and every key is never output', () => {
  const [t, d] = pair();
  for (const s of [t, d]) {
    for (const p of paths(s)) { if (p[0] === 'environment') continue; setAt(s, p, `${CANARY}${p.join('')}`); }
    s.extra = { [CANARY]: CANARY }; s.rows[CANARY] = { [CANARY]: CANARY };
    for (const k of ROW_IDS) s.rows[k][`${CANARY}k`] = CANARY;
  }
  const rep = evaluate(t, d);
  noLeak([CANARY], render(rep), 'canary everywhere');
  // and one slot at a time, with the canary also as the only invalid piece
  for (const p of paths(pair()[0])) { const [t1, d1] = pair(); setAt(t1, p, `${CANARY}z`); noLeak([CANARY], render(evaluate(t1, d1)), `canary at ${p.join('.')}`); }
});

test('L5: evidence strings are fixed vocabulary or digest tags only; keys are static field names or #n', { skip: !NEW }, () => {
  const rep = evaluate(...pair());
  const walk = (v, key) => {
    if (typeof v === 'string') assert.ok(T.EVIDENCE_VOCAB.has(v) || /^h:[0-9a-f]{12}$/.test(v), `evidence string at ${key} is neither vocabulary nor a tag`);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${key}[${i}]`));
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) { assert.ok(T.STATIC_KEYS.has(k) || /^#\d+$/.test(k), `evidence key ${k}`); walk(v[k], `${key}.${k}`); }
  };
  for (const r of rep.rows) walk(r.evidence, r.id);
  // the raw host / sha / digest values of the fixture are not in the evidence at all
  const j = JSON.stringify(rep.rows.map((r) => r.evidence));
  for (const raw of ['test.example.test', 'demo.example.test', 'indep-reviewer', 'builder-a', 'origin.example.test', 'a'.repeat(40), '20261201_a', 'index.handler']) assert.ok(!j.includes(raw), `raw value ${raw.slice(0, 4)} in evidence`);
});

// ---------------------------------------------------------------- CLI exit paths: success, reject, error
const dir = mkdtempSync(join(tmpdir(), `eqleak-${CANARY}-`));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const put = (name, content) => { const p = join(dir, name); writeFileSync(p, content); return p; };
const run = (args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024 }); return { code: r.status, out: `${r.stdout}\n${r.stderr}` }; };
const tokens = (s) => s.split(/[^A-Za-z0-9]+/).filter((x) => x.length >= 4);

test('L6: CLI never echoes input on success, reject and error paths (stdout and stderr, text and --json)', () => {
  const [t, d] = pair(); const m = lc(18);
  const cases = [];
  const leakT = side('TEST'); const leakD = side('DEMO');
  for (const [dotted, val] of compliant(m)) { setPath(leakT, dotted, val); setPath(leakD, dotted, val.replace(/^(.{3})/, 'q$1')); }
  rebind(leakT); rebind(leakD);
  cases.push(['ok-pair', JSON.stringify(t), JSON.stringify(d)]);
  cases.push(['compliant-secrets', JSON.stringify(leakT), JSON.stringify(leakD)]);
  cases.push(['not-json', `{"schemaVersion":1,"x":"${CANARY}1`, JSON.stringify(d)]);
  cases.push(['bom', `\uFEFF${JSON.stringify(t)}`, JSON.stringify(d)]);
  const dup = JSON.stringify(t).replace('"rows":{', `"rows":{"${CANARY}d":1,"${CANARY}d":2,`);
  cases.push(['duplicate-key', dup, JSON.stringify(d)]);
  const dupRow = JSON.stringify(t).replace('"Q1":{', '"Q1":{"sha":"deadbeef","sha":"cafe",');
  cases.push(['duplicate-row-key', dupRow, JSON.stringify(d)]);
  cases.push(['swapped', JSON.stringify(d), JSON.stringify(t)]);
  cases.push(['deep', `${'['.repeat(300)}"${CANARY}"${']'.repeat(300)}`, JSON.stringify(d)]);
  cases.push(['huge-string', JSON.stringify({ schemaVersion: 1, environment: 'TEST', rows: { Q1: { host: CANARY.repeat(200000) } } }), JSON.stringify(d)]);
  cases.push(['proto-keys', '{"schemaVersion":1,"environment":"TEST","rows":{"__proto__":{"x":1},"constructor":1}}', JSON.stringify(d)]);
  cases.push(['unknown-top', JSON.stringify({ ...t, [CANARY]: CANARY }), JSON.stringify(d)]);
  let i = 0;
  for (const [name, a, b] of cases) {
    const tp = put(`t${i}-${CANARY}.json`, a); const dp = put(`d${i}-${CANARY}.json`, b); i++;
    for (const extra of [[], ['--json']]) {
      const r = run(['--test', tp, '--demo', dp, ...extra]);
      assert.ok([0, 1, 2].includes(r.code), `${name} exit code`);
      noLeak([...tokens(a), ...tokens(b), CANARY, dir, basename(tp), basename(dp), tp], r.out, `cli ${name} ${extra.join('')}`);
    }
  }
  // error paths that never reach the evaluator: missing file named with the marker, bad flag values, missing args
  const missing = join(dir, `${CANARY}-nope.json`);
  for (const args of [['--test', missing, '--demo', missing], ['--test', put('ok.json', JSON.stringify(t))], [`--${CANARY}`, CANARY], ['--test', put('o2.json', JSON.stringify(t)), '--demo', put('o3.json', JSON.stringify(d)), '--max-age-hours', CANARY], ['--test', put('o4.json', JSON.stringify(t)), '--demo', put('o5.json', JSON.stringify(d)), '--now', CANARY]]) {
    const r = run(args);
    noLeak([CANARY, dir, basename(missing)], r.out, `cli error ${args.length}`);
  }
});
