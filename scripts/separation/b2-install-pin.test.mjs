// Q-832 (gap map a-3): B2 install image owner and sha256 pin guard. Red-first, no AWS, no docker, no database.
// The module under test can be swapped with B2_PIN_MODULE (used by the mutation proof).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const mod = await import(process.env.B2_PIN_MODULE ? pathToFileURL(process.env.B2_PIN_MODULE).href : './b2-install-pin.mjs');
const { checkPinConstant, readTfPin, checkInstallRecord, checkB2Pin } = mod;
const dir = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const tf = readFileSync(join(dir, 'marketplacesplit-b2.tf'), 'utf8');
const sh = readFileSync(join(dir, 'marketplacesplit-b2-install.sh'), 'utf8');
const HEAD = 'b755cff6a1c2d3e4f5061728394a5b6c7d8e9f01';
const GOOD = 'a'.repeat(63) + 'b';
const rec = (o = {}) => ({ sourceRepo: 'kiorly-marketplace', sourceHead: HEAD, frozenHead: HEAD, imageTag: HEAD.slice(0, 8), toolPath: 'prisma/split/baseline/marketplace.manifest.json', sha256: GOOD, ...o });

test('the all-zero constant is refused (code ZERO)', () => {
  const r = checkPinConstant('0'.repeat(64));
  assert.equal(r.ok, false); assert.equal(r.code, 'ZERO');
});
test('malformed constants are refused: short, long, uppercase, non-hex, empty, non-string', () => {
  for (const v of ['a'.repeat(63), 'a'.repeat(65), 'A'.repeat(64), 'g'.repeat(64), '', undefined, 5]) {
    const r = checkPinConstant(v); assert.equal(r.ok, false, String(v)); assert.equal(r.code, 'FORMAT', String(v));
  }
});
test('a 64 lowercase hex non-zero constant is accepted', () => assert.deepEqual(checkPinConstant(GOOD), { ok: true }));
test('readTfPin reads the committed constant from marketplacesplit-b2.tf', () => assert.match(readTfPin(tf), /^[0-9a-f]{64}$/));
test('readTfPin returns null when the constant is absent', () => assert.equal(readTfPin('locals {}'), null));
test('the committed tf and install script are consistent: the pin is the measured manifest hash (option Z) and passes the structural check', () => {
  const r = checkB2Pin({ tfText: tf, installSh: sh });
  assert.equal(r.structureOk, true, JSON.stringify(r));
  assert.equal(r.pinned, true, JSON.stringify(r));
  assert.equal(readTfPin(tf), 'c8d4805695bf5a8863e810069e17ca000b466f9a1f30b814cc6a2bed49c7eeec');
  assert.equal(checkB2Pin({ tfText: tf.replace(/mp_b2_install_sha = "[0-9a-f]{64}"/, `mp_b2_install_sha = "${'0'.repeat(64)}"`), installSh: sh }).pinCode, 'ZERO');
});
test('structure check fails when the install script no longer refuses a hash mismatch with exit 6', () => {
  const r = checkB2Pin({ tfText: tf, installSh: sh.replaceAll('exit 6', 'exit 0') });
  assert.equal(r.structureOk, false);
});
test('structure check fails when the placeholder is not substituted from the constant', () => {
  const r = checkB2Pin({ tfText: tf.replace('"@@INSTALL_SHA@@", local.mp_b2_install_sha', '"@@INSTALL_SHA@@", "x"'), installSh: sh });
  assert.equal(r.structureOk, false);
});
test('a valid record is accepted', () => assert.deepEqual(checkInstallRecord(rec()), { ok: true }));
test('record: source repo must be kiorly-marketplace', () => assert.equal(checkInstallRecord(rec({ sourceRepo: 'kiorly-clinic' })).code, 'SOURCE_REPO'));
test('record: image must be built from the frozen Marketplace head (sourceHead equals frozenHead)', () =>
  assert.equal(checkInstallRecord(rec({ sourceHead: 'c'.repeat(40) })).code, 'NOT_FROZEN_HEAD'));
test('record: tag is the first 8 lowercase hex of the head (image platform:<sha8>)', () => {
  assert.equal(checkInstallRecord(rec({ imageTag: 'd'.repeat(8) })).code, 'TAG_HEAD_MISMATCH');
  assert.equal(checkInstallRecord(rec({ imageTag: HEAD })).code, 'TAG_FORM');
  assert.equal(checkInstallRecord(rec({ imageTag: HEAD.slice(0, 8).toUpperCase() })).code, 'TAG_FORM');
  assert.equal(checkInstallRecord(rec({ imageTag: 'latest' })).code, 'TAG_FORM');
  assert.equal(checkInstallRecord(rec({ imageTag: 'b755cff6-marketplace-migrate' })).code, 'TAG_FORM');
});
test('record: tool path is fixed and a zero sha256 is refused', () => {
  assert.equal(checkInstallRecord(rec({ toolPath: 'scripts/marketplace-baseline-install.mjs' })).code, 'TOOL_PATH');
  assert.equal(checkInstallRecord(rec({ sha256: '0'.repeat(64) })).code, 'ZERO');
});
test('record: a non-40-hex head is refused', () => assert.equal(checkInstallRecord(rec({ sourceHead: 'abc', frozenHead: 'abc' })).code, 'HEAD_FORMAT'));
