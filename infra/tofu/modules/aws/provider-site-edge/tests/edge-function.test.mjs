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
const run = async (headers) => (await load(new Map([['ingress-secret', SECRET]]))({ request: { headers } })).headers;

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
  await assert.rejects(load(new Map())({ request: { headers: { host: { value: 'a.example' } } } }));
});
