#!/usr/bin/env node
// Produces the signed launch state that opens launch-locked flags on the live pilot (additive; does not edit or relax the guard or the manifest).
// It runs the SAME evaluator (launch-eval.mjs) and refuses unless the verdict is ELIGIBLE_FOR_FOUNDER_REVIEW, every G01-G20 is PASS, and the
// recorded founder approval names target clinic-live-pilot, repo kiorly-clinic and the candidate SHA and has not expired.
//   LAUNCH_STATE_SIGNING_KEY=<Ed25519 private key PEM, protected release job secret> node sign-launch-state.mjs [--manifest p] [--out apps/api/launch-state/launch-state.json] [--now ISO]
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, MANDATORY, VERDICT_ELIGIBLE } from '../launch-eval.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TARGET = 'clinic-live-pilot';
const REPO = 'kiorly-clinic';
const sortKeys = (v) => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
export const canonical = (state) => JSON.stringify(sortKeys(state));

export function buildState(manifest, now = new Date()) {
  const report = evaluate(manifest, { now: now.toISOString() });
  const reasons = [];
  if (report.verdict !== VERDICT_ELIGIBLE) reasons.push(`evaluator verdict ${report.verdict}`);
  const gates = Object.fromEntries((report.gates ?? []).map((g) => [g.id, g.effective ?? g.status]));
  for (const g of MANDATORY) if (gates[g] !== 'PASS') reasons.push(`${g} is ${gates[g] ?? 'missing'}`);
  const a = manifest.founderApproval ?? {};
  const sha = manifest.candidate?.repos?.[REPO]?.sha;
  if (a.approved !== true) reasons.push('no founder approval recorded');
  if (a.candidateId !== manifest.candidate?.id) reasons.push('founder approval is for a different candidate');
  if (!Array.isArray(a.targets) || !a.targets.includes(TARGET)) reasons.push(`founder approval does not name target ${TARGET}`);
  if (!a.expiresAtUtc || new Date(a.expiresAtUtc) <= now) reasons.push('founder approval missing expiry or expired');
  if (!sha || a.repoShas?.[REPO] !== sha) reasons.push('founder approval does not name the candidate sha');
  if (reasons.length) return { reasons };
  return { state: { version: 1, candidateId: manifest.candidate.id, target: TARGET, repo: REPO, sha, verdict: report.verdict, gates, founderApproved: true, issuedAtUtc: now.toISOString(), expiresAtUtc: a.expiresAtUtc } };
}

export function signState(state, privateKeyPem) {
  return { state, signature: sign(null, Buffer.from(canonical(state)), createPrivateKey(privateKeyPem)).toString('base64') };
}

function main(argv = process.argv.slice(2)) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const manifest = JSON.parse(readFileSync(resolve(arg('--manifest') ?? join(HERE, '..', 'launch-manifest.json')), 'utf8'));
  const { state, reasons } = buildState(manifest, arg('--now') ? new Date(arg('--now')) : new Date());
  if (!state) { console.error(`SIGN REFUSED: ${reasons.join('; ')}`); return 1; }
  const key = process.env.LAUNCH_STATE_SIGNING_KEY;
  if (!key) { console.error('SIGN REFUSED: LAUNCH_STATE_SIGNING_KEY is not set (protected release job only)'); return 1; }
  writeFileSync(resolve(arg('--out') ?? 'apps/api/launch-state/launch-state.json'), JSON.stringify(signState(state, key), null, 2) + '\n');
  console.log(`launch state signed for ${state.candidateId} sha ${state.sha.slice(0, 8)} until ${state.expiresAtUtc}`);
  return 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
