// Loads the real @kiorly/patient-identity engine: the installed package first, then the repository's vendored tarball.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');

export async function loadEngine() {
  try {
    const mod = await import('@kiorly/patient-identity');
    // An older installed copy (< 0.6.0) has no ClaimEngine: use the vendored tarball instead of reporting a false result.
    if (typeof mod.ClaimEngine === 'function' && typeof mod.IdentifierRegistry === 'function') return { mod, source: 'installed-package' };
  } catch { /* fall through */ }
  const vendor = join(repoRoot, 'vendor');
  const tgz = existsSync(vendor) ? readdirSync(vendor).filter((f) => /^kiorly-patient-identity-.*\.tgz$/.test(f)).sort().pop() : null;
  if (!tgz) throw new Error('patient-identity engine not found: install dependencies or restore vendor/*.tgz');
  const dir = mkdtempSync(join(tmpdir(), 'ps08-pi-'));
  mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['xzf', join(vendor, tgz), '-C', dir]);
  const entry = join(dir, 'package', 'dist', 'index.js');
  return { mod: await import(pathToFileURL(entry).href), source: `vendor/${tgz}` };
}
