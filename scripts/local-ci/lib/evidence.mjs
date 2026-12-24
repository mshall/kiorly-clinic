// Evidence records: one signed JSON per (repo, head sha, class). Device keys are Ed25519, generated on the device, private key
// mode 0600 outside every repository; only the public half goes into the device registry. Revocation = flag in the registry.
import { generateKeyPairSync, createPublicKey, createPrivateKey, sign, verify, createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonical, sha256, home } from './util.mjs';

const regFile = (h) => path.join(h, 'devices.json');
export const readRegistry = (h = home()) => { try { return JSON.parse(fs.readFileSync(regFile(h), 'utf8')); } catch { return { devices: [] }; } };
const writeRegistry = (h, reg) => { fs.mkdirSync(h, { recursive: true, mode: 0o700 }); fs.writeFileSync(regFile(h), JSON.stringify(reg, null, 2) + '\n', { mode: 0o600 }); };

/** Enroll THIS device: new keypair, private key stays here. class: DEVELOPMENT_WORKSTATION | DEDICATED_WORKER | ... */
export function enroll({ h = home(), label = 'device', deviceClass = 'DEVELOPMENT_WORKSTATION', now = new Date() } = {}) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' });
  const id = 'dev-' + createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 12);
  fs.mkdirSync(path.join(h, 'keys'), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(h, 'keys', `${id}.key`), privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  const reg = readRegistry(h);
  reg.devices.push({ id, label, deviceClass, publicKeyPem: pubPem, enrolledAt: now.toISOString(), revoked: false });
  writeRegistry(h, reg);
  return { id };
}
export function revoke(id, { h = home(), now = new Date() } = {}) {
  const reg = readRegistry(h); const d = reg.devices.find((x) => x.id === id);
  if (!d) return false;
  d.revoked = true; d.revokedAt = now.toISOString(); writeRegistry(h, reg); return true;
}
export const activeDevice = (h = home()) => readRegistry(h).devices.filter((d) => !d.revoked && fs.existsSync(path.join(h, 'keys', `${d.id}.key`)))[0] ?? null;

const payload = (rec) => { const { signature, ...rest } = rec; return Buffer.from(canonical(rest)); };
export function signRecord(rec, deviceId, h = home()) {
  const key = createPrivateKey(fs.readFileSync(path.join(h, 'keys', `${deviceId}.key`)));
  const body = { ...rec, worker: { ...rec.worker, deviceId } };
  return { ...body, signature: { alg: 'ed25519', keyId: deviceId, sig: sign(null, payload(body), key).toString('base64') } };
}
/** Verify signature against ENROLLED and NOT REVOKED keys only. Returns problem strings (empty = authentic). */
export function verifySignature(rec, reg = readRegistry()) {
  const s = rec?.signature;
  if (!s || s.alg !== 'ed25519') return ['EVIDENCE_UNSIGNED'];
  if (rec.worker?.deviceId !== s.keyId) return ['EVIDENCE_KEY_MISMATCH'];
  const d = reg.devices.find((x) => x.id === s.keyId);
  if (!d) return ['EVIDENCE_UNKNOWN_DEVICE'];
  if (d.revoked) return ['EVIDENCE_DEVICE_REVOKED'];
  let ok = false;
  try { ok = verify(null, payload(rec), createPublicKey(d.publicKeyPem), Buffer.from(s.sig, 'base64')); } catch { ok = false; }
  return ok ? [] : ['EVIDENCE_SIGNATURE_INVALID'];
}
export const evidencePath = (repo, sha, cls, h = home()) => path.join(h, 'evidence', repo.replace('/', '__'), sha, `${cls}.json`);
export function writeEvidence(rec, h = home()) {
  const f = evidencePath(rec.repo, rec.head, rec.class, h);
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  fs.writeFileSync(f, JSON.stringify(rec, null, 2) + '\n', { mode: 0o600 });
  return f;
}
export const readEvidence = (repo, sha, cls, h = home()) => { try { return JSON.parse(fs.readFileSync(evidencePath(repo, sha, cls, h), 'utf8')); } catch { return null; } };
/** Re-hash every artifact the record names (logs, inner evidence). A missing or changed file is a problem. */
export function verifyChecksums(rec, baseDir) {
  const out = [];
  for (const [name, want] of Object.entries(rec.checksums ?? {})) {
    let got = null; try { got = sha256(fs.readFileSync(path.join(baseDir, name))); } catch { /* missing */ }
    if (got !== want) out.push(`EVIDENCE_CHECKSUM_MISMATCH: ${name}`);
  }
  return out;
}

// ---- generic signed documents (sanitized public evidence, merge/status receipts). Same device keys, same registry, same trust rules.
const docPayload = (doc) => { const { signature, ...rest } = doc; return Buffer.from(canonical(rest)); };
export function signDoc(doc, deviceId, h = home()) {
  const key = createPrivateKey(fs.readFileSync(path.join(h, 'keys', `${deviceId}.key`)));
  return { ...doc, signature: { alg: 'ed25519', keyId: deviceId, sig: sign(null, docPayload(doc), key).toString('base64') } };
}
/** Problem codes for a signed document: unsigned, unknown or revoked key, invalid signature. Empty = authentic. */
export function verifyDoc(doc, reg = readRegistry()) {
  const s = doc?.signature;
  if (!s || typeof s !== 'object' || s.alg !== 'ed25519' || typeof s.keyId !== 'string' || typeof s.sig !== 'string') return ['EVIDENCE_UNSIGNED'];
  const d = (reg?.devices ?? []).find((x) => x.id === s.keyId);
  if (!d) return ['EVIDENCE_UNKNOWN_DEVICE'];
  if (d.revoked) return ['EVIDENCE_DEVICE_REVOKED'];
  let ok = false;
  try { ok = verify(null, docPayload(doc), createPublicKey(d.publicKeyPem), Buffer.from(s.sig, 'base64')); } catch { ok = false; }
  return ok ? [] : ['EVIDENCE_SIGNATURE_INVALID'];
}
