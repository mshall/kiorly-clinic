// Q-832 (gap map a-3): pure guard for the B2 install image pin. No AWS, no docker, no database, no file writes.
// Owner and procedure: _docs/separation/B2_INSTALL_IMAGE_OWNER_AND_SHA256_PROCEDURE_2026-12-30.md
const HEX64 = /^[0-9a-f]{64}$/;
const HEX40 = /^[0-9a-f]{40}$/;
const HEX8 = /^[0-9a-f]{8}$/;
// option Z (A8z): the pinned file is the baseline manifest inside the existing Marketplace TEST image platform:<sha8> (no install wrapper script)
export const TOOL_PATH = 'prisma/split/baseline/marketplace.manifest.json';

export function checkPinConstant(v) {
  if (typeof v !== 'string' || !HEX64.test(v)) return { ok: false, code: 'FORMAT', reason: 'sha256 must be 64 lowercase hex' };
  if (/^0+$/.test(v)) return { ok: false, code: 'ZERO', reason: 'all-zero constant: nothing can match, fail closed' };
  return { ok: true };
}

export function readTfPin(tfText) {
  const m = /mp_b2_install_sha\s*=\s*"([^"]*)"/.exec(tfText);
  return m ? m[1] : null;
}

export function checkInstallRecord(r) {
  if (!r || r.sourceRepo !== 'kiorly-marketplace') return { ok: false, code: 'SOURCE_REPO', reason: 'image must come from kiorly-marketplace' };
  if (!HEX40.test(r.sourceHead ?? '') || !HEX40.test(r.frozenHead ?? '')) return { ok: false, code: 'HEAD_FORMAT', reason: 'heads must be 40 lowercase hex' };
  if (r.sourceHead !== r.frozenHead) return { ok: false, code: 'NOT_FROZEN_HEAD', reason: 'image must be built from the frozen Marketplace head' };
  if (!HEX8.test(r.imageTag ?? '')) return { ok: false, code: 'TAG_FORM', reason: 'tag must be the first 8 lowercase hex of the github sha (image platform:<sha8>, workflow "Deploy to kx-test")' };
  if (r.imageTag !== r.sourceHead.slice(0, 8)) return { ok: false, code: 'TAG_HEAD_MISMATCH', reason: 'tag must be the first 8 hex of the source head' };
  if (r.toolPath !== TOOL_PATH) return { ok: false, code: 'TOOL_PATH', reason: 'manifest path is fixed' };
  const p = checkPinConstant(r.sha256);
  return p.ok ? { ok: true } : p;
}

// Structure: the tf substitutes the constant into the script, the script compares the in-image hash with it and refuses with exit 6.
export function checkB2Pin({ tfText, installSh }) {
  const problems = [];
  if (!/replace\(file\([^)]*marketplacesplit-b2-install\.sh"\),\s*"@@INSTALL_SHA@@",\s*local\.mp_b2_install_sha\)/.test(tfText)) problems.push('tf does not substitute @@INSTALL_SHA@@ from local.mp_b2_install_sha');
  if (!/"\$got"\s*=\s*"@@INSTALL_SHA@@"\s*\]\s*\|\|\s*\{[^}]*exit 6;?\s*\}/.test(installSh)) problems.push('install script does not refuse a hash mismatch with exit 6');
  const pin = readTfPin(tfText);
  if (pin === null) problems.push('mp_b2_install_sha not found');
  const c = pin === null ? { ok: false, code: 'MISSING' } : checkPinConstant(pin);
  return { structureOk: problems.length === 0, problems, pinned: c.ok, pinCode: c.ok ? null : c.code };
}
