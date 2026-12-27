#!/usr/bin/env node
// Lifecycle GC for disposable CI/test Docker volumes.
// Removes ONLY volumes labelled kiorly.purpose=ci-scratch whose kiorly.created + kiorly.ttl-hours has passed
// AND that no container (running or stopped) references. Never prunes, never touches unlabelled volumes.
// Dry-run by default; pass --apply to remove. Every decision is printed.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const PURPOSE_LABEL = 'kiorly.purpose';
export const PURPOSE_VALUE = 'ci-scratch';

/** Labels every scratch container/volume must carry. */
export function scratchLabels(owner, ttlHours = 6, nowSec = Math.floor(Date.now() / 1000)) {
  return {
    'kiorly.owner': owner,
    [PURPOSE_LABEL]: PURPOSE_VALUE,
    'kiorly.created': String(nowSec),
    'kiorly.ttl-hours': String(ttlHours),
  };
}

/** `--label k=v` argument pairs for docker run / docker volume create. */
export function labelArgs(labels) {
  return Object.entries(labels).flatMap(([k, v]) => ['--label', `${k}=${v}`]);
}

/**
 * Pure decision. volume = { name, labels }, referenced = boolean | null (null = unknown, fail closed).
 * Returns { action: 'remove' | 'keep', reason }.
 */
export function decide(volume, referenced, nowSec) {
  const labels = volume.labels || {};
  if (labels[PURPOSE_LABEL] !== PURPOSE_VALUE) return { action: 'keep', reason: 'not labelled ci-scratch' };
  const created = Number(labels['kiorly.created']);
  const ttl = Number(labels['kiorly.ttl-hours']);
  if (!Number.isInteger(created) || created <= 0 || !Number.isFinite(ttl) || ttl <= 0) {
    return { action: 'keep', reason: 'created/ttl label missing or invalid' };
  }
  const expiresAt = created + ttl * 3600;
  if (nowSec < expiresAt) return { action: 'keep', reason: `not expired (${expiresAt - nowSec}s left)` };
  if (referenced === null) return { action: 'keep', reason: 'reference check failed' };
  if (referenced) return { action: 'keep', reason: 'referenced by a container' };
  return { action: 'remove', reason: 'expired and unreferenced' };
}

/**
 * docker(args) -> { status, stdout }. Only these subcommands are ever issued:
 * volume ls, volume inspect, ps -a, volume rm. Never prune.
 */
export function runGc(docker, { apply = false, nowSec = Math.floor(Date.now() / 1000), log = console.log } = {}) {
  const ls = docker(['volume', 'ls', '-q', '--filter', `label=${PURPOSE_LABEL}=${PURPOSE_VALUE}`]);
  if (ls.status !== 0) { log('ERROR docker volume ls failed'); return { removed: 0, kept: 0, failed: 1 }; }
  const names = ls.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  let removed = 0, kept = 0, failed = 0;
  for (const name of names) {
    const insp = docker(['volume', 'inspect', '--format', '{{json .Labels}}', name]);
    let labels = {};
    try { labels = JSON.parse(insp.stdout || 'null') || {}; } catch { labels = {}; }
    const ps = docker(['ps', '-a', '-q', '--filter', `volume=${name}`]);
    const referenced = ps.status === 0 ? ps.stdout.trim().length > 0 : null;
    const d = decide({ name, labels: insp.status === 0 ? labels : {} }, referenced, nowSec);
    if (d.action !== 'remove') { kept++; log(`KEEP   ${name}  (${d.reason})`); continue; }
    if (!apply) { log(`WOULD-REMOVE ${name}  (${d.reason}; dry-run)`); continue; }
    const rm = docker(['volume', 'rm', name]);
    if (rm.status === 0) { removed++; log(`REMOVED ${name}  (${d.reason})`); }
    else { failed++; log(`FAILED ${name}  (volume rm refused; kept)`); }
  }
  log(`summary: considered=${names.length} removed=${removed} kept=${kept} failed=${failed} mode=${apply ? 'apply' : 'dry-run'}`);
  return { removed, kept, failed };
}

const realDocker = (args) => {
  const r = spawnSync('docker', args, { encoding: 'utf8', timeout: 60000 });
  return { status: r.status ?? 1, stdout: r.stdout || '' };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const apply = process.argv.includes('--apply');
  const r = runGc(realDocker, { apply });
  process.exit(r.failed ? 1 : 0);
}
