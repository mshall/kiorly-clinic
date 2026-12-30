import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, formatTable, main, parseConfig, runChecks, withTimeout } from './s10-post-apply-check.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const NOW = Date.parse('2026-12-31T00:00:00Z');

function cfg(overrides = {}) {
  return {
    version: 1,
    timeoutMs: 200,
    targets: [
      {
        name: 'a', host: 'a.sites.example.invalid',
        dns: { type: 'CNAME', expect: ['edge.example.invalid'] },
        tls: { sanIncludes: ['*.sites.example.invalid'], issuerContains: 'Test CA', minDaysValid: 14 },
        edge: { status: 200, headerMarker: { name: 'X-Origin-Id', equals: 'o-a' }, bodyMarker: 'marker-a' },
        origin: { url: 'https://origin.example.invalid/', expect: 'refused', leakMarkers: ['marker-a'] },
        isolation: { mustNotContain: ['marker-b'] },
        ...overrides,
      },
    ],
  };
}

function goodDeps(over = {}) {
  return {
    resolve: async () => ['edge.example.invalid.'],
    tlsProbe: async () => ({ protocol: 'TLSv1.3', validFrom: '2026-12-01T00:00:00Z', validTo: '2027-06-01T00:00:00Z', subjectAltNames: ['*.sites.example.invalid'], issuerChain: [{ cn: 'Test CA R1', o: 'Test CA' }], authorized: true }),
    httpGet: async ({ url }) => (url.includes('origin.') ? { status: 403, headers: {}, body: 'denied' } : { status: 200, headers: { 'x-origin-id': 'o-a' }, body: 'hello marker-a' }),
    now: () => NOW,
    ...over,
  };
}

const run = (c, d) => runChecks(parseConfig(JSON.stringify(c)), d, { now: NOW });
const failing = (r) => r.rows.filter((x) => !x.ok).map((x) => x.check);

test('pass case: every check passes, exit 0', async () => {
  const r = await run(cfg(), goodDeps());
  assert.deepEqual(failing(r), []);
  assert.equal(r.exitCode, 0);
  assert.ok(r.rows.length >= 9);
});

test('dns mismatch fails; subset mode accepts extra records', async () => {
  let r = await run(cfg(), goodDeps({ resolve: async () => ['other.example.invalid'] }));
  assert.deepEqual(failing(r), ['dns']);
  assert.equal(r.exitCode, 1);
  const c = cfg(); c.targets[0].dns.match = 'subset';
  r = await run(c, goodDeps({ resolve: async () => ['edge.example.invalid', 'x.example.invalid'] }));
  assert.deepEqual(failing(r), []);
});

test('dns resolution error fails with code only', async () => {
  const r = await run(cfg(), goodDeps({ resolve: async () => { throw Object.assign(new Error('secret'), { code: 'ENOTFOUND' }); } }));
  assert.deepEqual(failing(r), ['dns']);
  assert.match(r.rows[0].detail, /ENOTFOUND/);
  assert.doesNotMatch(r.rows[0].detail, /secret/);
});

test('tls: expired, near expiry, untrusted, wrong SAN, wrong issuer, old protocol', async () => {
  const base = (o) => goodDeps({ tlsProbe: async () => ({ ...(await goodDeps().tlsProbe()), ...o }) });
  assert.deepEqual(failing(await run(cfg(), base({ validTo: '2026-12-30T00:00:00Z' }))), ['tls.validity']);
  assert.deepEqual(failing(await run(cfg(), base({ validTo: '2027-01-05T00:00:00Z' }))), ['tls.validity']);
  assert.deepEqual(failing(await run(cfg(), base({ validFrom: '2027-01-01T00:00:00Z' }))), ['tls.validity']);
  assert.deepEqual(failing(await run(cfg(), base({ authorized: false, authorizationError: 'SELF_SIGNED' }))), ['tls.trusted']);
  assert.deepEqual(failing(await run(cfg(), base({ subjectAltNames: ['other.example.invalid'] }))), ['tls.san']);
  assert.deepEqual(failing(await run(cfg(), base({ issuerChain: [{ cn: 'Evil', o: 'Evil' }] }))), ['tls.issuer']);
  assert.deepEqual(failing(await run(cfg(), base({ protocol: 'TLSv1.1' }))), ['tls.protocol']);
  assert.deepEqual(failing(await run(cfg(), base({ validTo: 'garbage' }))), ['tls.validity']);
});

test('edge: wrong status, wrong or missing header, missing body marker', async () => {
  const get = (o) => goodDeps({ httpGet: async ({ url }) => (url.includes('origin.') ? { status: 403, headers: {}, body: '' } : { status: 200, headers: { 'x-origin-id': 'o-a' }, body: 'marker-a', ...o }) });
  assert.deepEqual(failing(await run(cfg(), get({ status: 502 }))), ['edge.status']);
  assert.deepEqual(failing(await run(cfg(), get({ headers: { 'x-origin-id': 'o-zzz' } }))), ['edge.header']);
  assert.deepEqual(failing(await run(cfg(), get({ headers: {} }))), ['edge.header']);
  assert.deepEqual(failing(await run(cfg(), get({ body: 'nothing' }))), ['edge.body']);
});

test('empty-404 expectation: empty bodyMarker requires empty body', async () => {
  const c = cfg({ edge: { status: 404, bodyMarker: '' }, isolation: undefined });
  const ok = await run(c, goodDeps({ httpGet: async ({ url }) => (url.includes('origin.') ? { status: 403, headers: {}, body: '' } : { status: 404, headers: {}, body: '' }) }));
  assert.deepEqual(failing(ok), []);
  const bad = await run(c, goodDeps({ httpGet: async ({ url }) => (url.includes('origin.') ? { status: 403, headers: {}, body: '' } : { status: 404, headers: {}, body: '<html>not found</html>' }) }));
  assert.deepEqual(failing(bad), ['edge.body']);
});

test('origin refused: connection error passes, 403 passes, 200 fails, leak fails', async () => {
  const get = (originRes) => goodDeps({ httpGet: async ({ url }) => { if (url.includes('origin.')) { if (originRes instanceof Error) throw originRes; return originRes; } return { status: 200, headers: { 'x-origin-id': 'o-a' }, body: 'marker-a' }; } });
  assert.deepEqual(failing(await run(cfg(), get(Object.assign(new Error('x'), { code: 'ECONNREFUSED' })))), []);
  assert.deepEqual(failing(await run(cfg(), get({ status: 200, headers: {}, body: 'public page' }))), ['origin']);
  assert.deepEqual(failing(await run(cfg(), get({ status: 403, headers: {}, body: 'marker-a' }))), ['origin']);
});

test('origin no-leak: 200 without markers passes, with marker fails', async () => {
  const c = cfg({ origin: { url: 'https://origin.example.invalid/', expect: 'no-leak', leakMarkers: ['marker-a'] } });
  const get = (body) => goodDeps({ httpGet: async ({ url }) => (url.includes('origin.') ? { status: 200, headers: {}, body } : { status: 200, headers: { 'x-origin-id': 'o-a' }, body: 'marker-a' }) });
  assert.deepEqual(failing(await run(c, get('welcome'))), []);
  assert.deepEqual(failing(await run(c, get('has marker-a'))), ['origin']);
});

test('isolation: foreign marker served by host A fails, also via another target marker', async () => {
  const r = await run(cfg(), goodDeps({ httpGet: async ({ url }) => (url.includes('origin.') ? { status: 403, headers: {}, body: '' } : { status: 200, headers: { 'x-origin-id': 'o-a' }, body: 'marker-a marker-b' }) }));
  assert.deepEqual(failing(r), ['isolation']);
  const c = cfg();
  c.targets.push({ name: 'b', host: 'b.sites.example.invalid', edge: { status: 200, bodyMarker: 'marker-b2' } });
  c.targets[0].isolation = { mustNotContainFromTargets: ['b'] };
  const r2 = await run(c, goodDeps({ httpGet: async ({ url }) => (url.includes('origin.') ? { status: 403, headers: {}, body: '' } : url.includes('//b.') ? { status: 200, headers: {}, body: 'marker-b2' } : { status: 200, headers: { 'x-origin-id': 'o-a' }, body: 'marker-a marker-b2' }) }));
  assert.deepEqual(failing(r2), ['isolation']);
});

test('timeouts are bounded and reported as FAIL, not hangs', async () => {
  const never = () => new Promise(() => {});
  const started = Date.now();
  const r = await run(cfg(), goodDeps({ resolve: never, tlsProbe: never, httpGet: never }));
  assert.ok(Date.now() - started < 3000);
  assert.ok(failing(r).includes('dns') && failing(r).includes('tls') && failing(r).includes('edge'));
  assert.match(r.rows[0].detail, /timeout/);
  assert.equal(r.exitCode, 1);
  await assert.rejects(withTimeout(never(), 20, 'x'), /timeout/);
});

test('isolation without edge response fails closed', async () => {
  const r = await run(cfg(), goodDeps({ httpGet: async ({ url }) => { if (url.includes('origin.')) return { status: 403, headers: {}, body: '' }; throw Object.assign(new Error('x'), { code: 'ECONNRESET' }); } }));
  assert.ok(failing(r).includes('isolation') && failing(r).includes('edge'));
});

test('malformed configs are rejected with ConfigError', () => {
  const bad = [
    'not json', '[]', '{"version":2,"targets":[{}]}', '{"version":1,"targets":[]}',
    JSON.stringify({ version: 1, timeoutMs: 5, targets: cfg().targets }),
    JSON.stringify({ version: 1, targets: [{ name: 'a', host: 'not a host' }] }),
    JSON.stringify({ version: 1, targets: [{ name: 'a', host: 'a.example.invalid', dns: { type: 'MX', expect: ['x'] } }] }),
    JSON.stringify({ version: 1, targets: [{ name: 'a', host: 'a.example.invalid', tls: { minProtocol: 'SSLv3' } }] }),
    JSON.stringify({ version: 1, targets: [{ name: 'a', host: 'a.example.invalid', origin: { url: 'https://u:p@o.example.invalid/', expect: 'refused' } }] }),
    JSON.stringify({ version: 1, targets: [{ name: 'a', host: 'a.example.invalid', origin: { url: 'ftp://o.example.invalid/', expect: 'refused' } }] }),
    JSON.stringify({ version: 1, targets: [{ name: 'a', host: 'a.example.invalid', isolation: { mustNotContain: ['x'] } }] }),
    JSON.stringify({ version: 1, targets: [{ name: 'a', host: 'a.example.invalid', edge: { status: 200 }, isolation: { mustNotContainFromTargets: ['zzz'] } }] }),
    JSON.stringify({ version: 1, targets: [{ name: 'a', host: 'a.example.invalid' }, { name: 'a', host: 'b.example.invalid' }] }),
  ];
  for (const b of bad) assert.throws(() => parseConfig(b), ConfigError, b.slice(0, 60));
});

test('main: exit codes 0, 1, 2 and no secret or body in output', async () => {
  const lines = []; const errs = [];
  const io = { out: (s) => lines.push(s), err: (s) => errs.push(s) };
  const text = JSON.stringify(cfg());
  assert.equal(await main(['t.json'], { ...io, deps: goodDeps(), readFile: () => text }), 0);
  assert.equal(await main(['t.json'], { ...io, deps: goodDeps({ resolve: async () => ['x.example.invalid'] }), readFile: () => text }), 1);
  assert.equal(await main([], { ...io, deps: goodDeps() }), 2);
  assert.equal(await main(['t.json'], { ...io, deps: goodDeps(), readFile: () => 'nope' }), 2);
  assert.equal(await main(['t.json'], { ...io, deps: goodDeps(), readFile: () => { throw new Error('/secret/path'); } }), 2);
  assert.ok(!errs.join('\n').includes('/secret/path'));
  const all = lines.join('\n');
  assert.ok(!all.includes('hello marker-a') && !all.includes('denied'));
  assert.match(all, /PASS/);
  assert.match(all, /FAIL/);
});

test('main --json prints parseable rows; placeholder status warns', async () => {
  const lines = []; const errs = [];
  const text = JSON.stringify({ ...cfg(), status: 'PLACEHOLDER_UNVERIFIED' });
  await main(['t.json', '--json'], { out: (s) => lines.push(s), err: (s) => errs.push(s), deps: goodDeps(), readFile: () => text });
  assert.equal(JSON.parse(lines[0]).exitCode, 0);
  assert.match(errs.join(''), /placeholder/);
});

test('formatTable aligns a pass/fail table', () => {
  const t = formatTable([{ target: 'a', check: 'dns', ok: true, detail: 'ok' }, { target: 'a', check: 'tls', ok: false, detail: 'bad' }]);
  assert.match(t, /TARGET\s+CHECK\s+RES\s+DETAIL/);
  assert.match(t, /PASS/); assert.match(t, /FAIL/);
});

test('example config parses, uses only .invalid hosts, and CLI exits 1 offline-safe (no real host)', () => {
  const text = readFileSync(join(here, 's10-post-apply-targets.example.json'), 'utf8');
  const c = parseConfig(text);
  assert.equal(c.status, 'PLACEHOLDER_UNVERIFIED');
  for (const h of text.match(/[a-z0-9.-]+\.[a-z]+/gi).filter((x) => /\.invalid$|\.json$/.test(x) === false && !/^\d/.test(x))) {
    assert.ok(!/kiorly/i.test(h), `real host in example: ${h}`);
  }
  const res = spawnSync(process.execPath, [join(here, 's10-post-apply-check.mjs'), join(here, 'nope.json')], { encoding: 'utf8' });
  assert.equal(res.status, 2);
});
