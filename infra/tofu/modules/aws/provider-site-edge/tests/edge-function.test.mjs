// Runs the real CloudFront function with a stand-in KeyValueStore. No AWS. `node --test <this file>`.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const SECRET = 'fixture-ingress-secret-0123456789abcdef';
const EDGE_ID = 'kiorly-provider-sites-test';
const NOW_S = 1800000000;
const source = readFileSync(new URL('../host-header.js.tftpl', import.meta.url), 'utf8')
  .replaceAll('${kvs_id}', 'kvs-fixture').replaceAll('${secret_key}', 'ingress-secret').replaceAll('${edge_id}', EDGE_ID)
  .replace(/^import cf from 'cloudfront';$/m, '');

function load(store) {
  const context = {
    require: createRequire(import.meta.url),
    Date: { now: () => NOW_S * 1000 + 999 },
    cf: { kvs: () => ({ get: async (k) => { if (!store.has(k)) throw new Error('KeyNotFound'); return store.get(k); } }) },
  };
  return vm.runInNewContext(`${source}\nhandler`, context);
}
const call = async (headers, method) => load(new Map([['ingress-secret', SECRET]]))({ request: { method, headers } });
const run = async (headers, method = 'GET') => (await call(headers, method)).headers;

test('signs the normalised viewer host (conformance vector shared with kiorly-provider-services)', async () => {
  const h = await run({ host: { value: 'Dr-Demo.Test.Kiorly.com.' } });
  assert.equal(h['x-kiorly-edge-host'].value, 'dr-demo.test.kiorly.com');
  assert.equal(h['x-kiorly-edge-id'].value, EDGE_ID);
  assert.equal(h['x-kiorly-edge-ts'].value, String(NOW_S));
  assert.equal(h['x-kiorly-edge-sig'].value, 'dO0OCVn9Mfj3O4KqHckE9tbAeoUTkQ3vKLydZikNXvQ');
  assert.equal(h['x-kiorly-edge-sig'].value, createHmac('sha256', SECRET).update(`v1|dr-demo.test.kiorly.com|${EDGE_ID}|${NOW_S}`).digest('base64url'));
});

test('client-supplied ingress headers are overwritten', async () => {
  const forged = { value: 'victim.example' };
  const h = await run({ host: { value: 'mine.example' }, 'x-kiorly-edge-host': { value: 'victim.example', multiValue: [forged, forged] }, 'x-kiorly-edge-id': forged, 'x-kiorly-edge-ts': forged, 'x-kiorly-edge-sig': forged });
  assert.equal(h['x-kiorly-edge-host'].value, 'mine.example');
  assert.equal(h['x-kiorly-edge-host'].multiValue, undefined);
  for (const n of ['id', 'ts', 'sig']) assert.notEqual(h[`x-kiorly-edge-${n}`].value, forged.value);
});

test('no signing key, no request to the origin', async () => {
  await assert.rejects(load(new Map())({ request: { method: 'POST', headers: { host: { value: 'a.example' } } } }));
});

test('a journey POST is signed and keeps its session, key and content type', async () => {
  const sent = { 'x-kiorly-guest-session': { value: 'fixture-session' }, 'idempotency-key': { value: 'fixture-key-1' }, 'content-type': { value: 'application/json' } };
  const h = await run({ host: { value: 'mine.example' }, ...sent, 'x-kiorly-edge-sig': { value: 'forged' } }, 'POST');
  for (const [name, header] of Object.entries(sent)) assert.equal(h[name].value, header.value);
  assert.equal(h['x-kiorly-edge-host'].value, 'mine.example');
  assert.notEqual(h['x-kiorly-edge-sig'].value, 'forged');
});

test('a client-supplied forwarding chain is dropped', async () => {
  const h = await run({ host: { value: 'mine.example' }, 'x-forwarded-for': { value: '203.0.113.9' } }, 'POST');
  assert.equal(h['x-forwarded-for'], undefined);
});

test('PUT, PATCH and DELETE are answered at the edge, uncached', async () => {
  for (const method of ['PUT', 'PATCH', 'DELETE']) {
    const out = await call({ host: { value: 'mine.example' } }, method);
    assert.equal(out.statusCode, 405);
    assert.equal(out.headers['cache-control'].value, 'no-store');
  }
});

test('the function writes no log line', () => {
  assert.doesNotMatch(source, /console\./);
});
