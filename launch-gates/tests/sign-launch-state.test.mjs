import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync, verify, createPublicKey } from 'node:crypto';
import { buildState, signState, canonical } from '../tools/sign-launch-state.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const manifest = () => JSON.parse(readFileSync(join(HERE, '..', 'launch-manifest.json'), 'utf8'));

test('the real manifest (NO_GO, no founder approval) is refused: no state can be produced', () => {
  const r = buildState(manifest());
  assert.equal(r.state, undefined);
  assert.ok(r.reasons.some((x) => /NO_GO/.test(x)));
  assert.ok(r.reasons.some((x) => /no founder approval/.test(x)));
});

test('founder approval alone cannot produce a state while gates are not PASS', () => {
  const m = manifest();
  m.founderApproval = { approved: true, approvedBy: 'x', approvedAtUtc: '2026-12-23T00:00:00Z', expiresAtUtc: '2099-01-01T00:00:00Z', candidateId: m.candidate.id, targets: ['clinic-live-pilot'], repoShas: { 'kiorly-clinic': m.candidate.repos['kiorly-clinic'].sha } };
  const r = buildState(m);
  assert.equal(r.state, undefined);
  assert.ok(r.reasons.some((x) => /G01 is (FAIL|NOT_RUN|BLOCKED|STALE)/.test(x)));
});

test('signState round-trips with Ed25519 and a tampered state does not verify', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const state = { version: 1, b: 2, a: 1 };
  const f = signState(state, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const pub = createPublicKey(publicKey.export({ type: 'spki', format: 'pem' }));
  assert.equal(verify(null, Buffer.from(canonical(state)), pub, Buffer.from(f.signature, 'base64')), true);
  assert.equal(verify(null, Buffer.from(canonical({ ...state, a: 9 })), pub, Buffer.from(f.signature, 'base64')), false);
});

test('a state without a key id is refused (rotation needs overlapping key ids)', () => {
  const r = buildState(manifest(), new Date(), undefined);
  assert.ok(r.reasons.some((x) => /LAUNCH_STATE_KID/.test(x)));
});

test('the CLI refuses on the real manifest and never writes a file (no key, no signature, NO_GO)', async () => {
  const { spawnSync } = await import('node:child_process');
  const { existsSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const out = join(mkdtempSync(join(tmpdir(), 'ls-')), 'state.json');
  const r = spawnSync('node', [join(HERE, '..', 'tools', 'sign-launch-state.mjs'), '--out', out], { encoding: 'utf8', env: { ...process.env, LAUNCH_STATE_SIGNING_KEY: '', LAUNCH_STATE_KID: 'k1' } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /SIGN REFUSED/);
  assert.equal(existsSync(out), false);
});
