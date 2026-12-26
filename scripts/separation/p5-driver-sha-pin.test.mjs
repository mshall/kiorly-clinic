// W689 (26 Dec 2026): guards the reviewed sha256 pin of the P5 driver in the TEST document providersplit-p5.tf.
// The tofu precondition is `sha256(file(scripts/separation/p5-ivg-driver.mjs)) == local.p5_drv_sha` (sha256 of the raw file bytes, hex).
// Without this test the pin drifts silently (a driver change merges, the next `tofu plan` fails). When this fails: review the driver change,
// then set `p5_drv_sha` in providersplit-p5.tf to the value printed below (`shasum -a 256 scripts/separation/p5-ivg-driver.mjs`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const tfPath = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5.tf');
const drvPath = join(here, 'p5-ivg-driver.mjs');
const tf = readFileSync(tfPath, 'utf8');

test('providersplit-p5.tf keeps its plan-time sha256 precondition on the driver file', () => {
  assert.match(tf, /p5_drv_file\s+=\s+file\("\$\{path\.module\}\/\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/scripts\/separation\/p5-ivg-driver\.mjs"\)/);
  assert.match(tf, /condition\s+=\s+sha256\(local\.p5_drv_file\) == local\.p5_drv_sha/);
  assert.equal((tf.match(/p5_drv_sha\s+=\s+"/g) ?? []).length, 1, 'exactly one pin constant');
});

test('the committed p5_drv_sha equals the sha256 of scripts/separation/p5-ivg-driver.mjs', () => {
  const pin = tf.match(/p5_drv_sha\s+=\s+"([0-9a-f]{64})"/)?.[1];
  assert.ok(pin, 'p5_drv_sha is a 64 hex constant');
  const actual = createHash('sha256').update(readFileSync(drvPath)).digest('hex');
  assert.equal(pin, actual, `stale pin: review the driver change, then set p5_drv_sha to ${actual} in providersplit-p5.tf`);
});
