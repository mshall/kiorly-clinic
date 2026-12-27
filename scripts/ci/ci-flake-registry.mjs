#!/usr/bin/env node
// V22.3 workstream I+14: deterministic flake registry validator (analysis tool, not wired into any workflow).
// A quarantine entry is accepted only with a recorded signature, an owner and an expiry.
// A quarantine never removes a check from ci-required: it only labels a known failure signature.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MAX_QUARANTINE_DAYS = 14;
const DAY = 86400000;
const KEYS = new Set(['id', 'repo', 'job', 'test', 'owner', 'signature', 'evidenceRun', 'createdAt', 'expires', 'mechanism',
  'removesFromRequired', 'skip', 'countsAsPass']); // the last three exist only so they get a specific refusal

/** Returns a list of problems (empty list = valid). `now` is injected so tests are deterministic. */
export function validateRegistry(reg, now) {
  const problems = [];
  const entries = Array.isArray(reg?.entries) ? reg.entries : null;
  if (!entries) return ['registry must have an "entries" array'];
  const ids = new Set();
  for (const [i, e] of entries.entries()) {
    const at = `entries[${i}]${e?.id ? ` (${e.id})` : ''}`;
    if (!e || typeof e !== 'object') { problems.push(`${at}: not an object`); continue; }
    for (const k of Object.keys(e)) if (!KEYS.has(k)) problems.push(`${at}: unknown key "${k}"`);
    if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(e.id ?? '')) problems.push(`${at}: id must be a kebab-case slug`);
    if (ids.has(e.id)) problems.push(`${at}: duplicate id`);
    ids.add(e.id);
    for (const k of ['repo', 'job', 'test', 'owner', 'evidenceRun']) {
      if (typeof e[k] !== 'string' || !e[k].trim()) problems.push(`${at}: missing ${k}`);
    }
    if (typeof e.signature !== 'string' || e.signature.trim().length < 12) {
      problems.push(`${at}: signature must be a concrete text of at least 12 characters`);
    } else if (/^(\.\*|\.\+|\^?\$?)$/.test(e.signature.trim())) {
      problems.push(`${at}: signature matches everything`);
    }
    const created = Date.parse(e.createdAt);
    const expires = Date.parse(e.expires);
    if (Number.isNaN(created) || Number.isNaN(expires)) problems.push(`${at}: createdAt and expires must be ISO dates`);
    else {
      if (expires <= created) problems.push(`${at}: expires must be after createdAt`);
      if (expires - created > MAX_QUARANTINE_DAYS * DAY) problems.push(`${at}: expiry longer than ${MAX_QUARANTINE_DAYS} days`);
      if (created > now) problems.push(`${at}: createdAt is in the future`);
      if (expires - now > MAX_QUARANTINE_DAYS * DAY) problems.push(`${at}: expires more than ${MAX_QUARANTINE_DAYS} days from now`);
      if (expires <= now) problems.push(`${at}: expired (fix the test or renew with new evidence)`);
    }
    if (e.removesFromRequired === true || e.skip === true) problems.push(`${at}: a quarantine may never skip the test or remove the check from ci-required`);
    if (e.countsAsPass === true) problems.push(`${at}: a quarantined failure is never counted as a pass`);
  }
  return problems;
}

/** Match failure text against non-expired entries. Matching only labels a failure; the caller still fails the job. */
export function matchSignature(text, reg, now) {
  const hit = [];
  for (const e of reg.entries ?? []) {
    if (Date.parse(e.expires) <= now) continue;
    if (typeof e.signature === 'string' && text.includes(e.signature)) hit.push(e.id);
  }
  return hit;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  if (!file) { console.error('usage: ci-flake-registry.mjs <registry.json>'); process.exit(2); }
  const problems = validateRegistry(JSON.parse(fs.readFileSync(file, 'utf8')), Date.now());
  for (const p of problems) console.error(p);
  process.exit(problems.length ? 1 : 0);
}
