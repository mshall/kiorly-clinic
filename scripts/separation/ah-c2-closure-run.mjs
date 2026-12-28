#!/usr/bin/env node
// Q-476 R1 point 9 (G1..G3): closure-run recorder. FIXTURE_TESTED only; reads git (merge-base, rev-parse) and two input files, writes nothing,
// marks nothing MET. It refuses a non-pinned review ref and records what a reviewer needs to re-derive the run: T, origin/main, the sha256 of
// the reviews JSON and of heads.json, and the explicit clock.
// Usage: node ah-c2-closure-run.mjs --repo-dir <clinic checkout> --h0 <40hex H0> --ref <40hex T> --source origin/main --reviews reviews.json --heads heads.json --now <ISO UTC>
// Exit: 0 valid run, 1 INVALID (reason code in the printed object), 2 bad input.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildChain, chainOk, DEFAULT_MANIFEST_PATH } from './ah-c2-registration-chain.mjs';

export const RUN_VERSION = 'ah-c2-closure-run/1';
const HEX40 = /^[0-9a-f]{40}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

/** @param {{h0:string,ref:string,source:string,reviewsText:string,headsText:string,now:string,git:(args:string[])=>{status:number,stdout:string},chainCheck?:(h0:string,ref:string)=>{ok:boolean,reasonCode?:string,message?:string}}} o
 *  chainCheck applies R1 point 2(b)-(d) (the registration chain's own function) to T when T != H0 (note N4). Absent with T != H0: fails closed. */
export function recordClosureRun({ h0, ref, source, reviewsText, headsText, now, git, chainCheck }) {
  const bad = (reasonCode, message) => ({ version: RUN_VERSION, valid: false, reasonCode, message, h0, ref, source, now });
  if (typeof h0 !== 'string' || !HEX40.test(h0)) return bad('R1_H0_MISSING', 'h0 (40 lowercase hex) is required: T must be a descendant of H0');
  if (typeof ref !== 'string' || !HEX40.test(ref)) return bad('R1_REF_NOT_PINNED', 'ref must be the pinned T commit sha (40 lowercase hex), never a branch or origin/main');
  if (typeof now !== 'string' || !ISO_UTC.test(now) || Number.isNaN(Date.parse(now))) return bad('R1_NOW_MISSING', 'an explicit --now (ISO UTC date-time) is required for a counted run');
  if (git(['merge-base', '--is-ancestor', h0, ref]).status !== 0) return bad('R1_REF_NOT_DESCENDANT_OF_H0', `H0 ${h0} is not an ancestor of T ${ref} (or git failed)`);
  // N2: existing mailbox records must not change between H0 and T (additions allowed)
  const ns = git(['diff', '--name-status', '--no-renames', '-z', `${h0}..${ref}`, '--', '_docs/agent-mailbox/']);
  if (ns.status !== 0) return bad('R1_MAILBOX_DIFF_UNREADABLE', 'cannot read the mailbox diff between H0 and T');
  const parts = String(ns.stdout).split('\0').filter((x) => x.length > 0); const mutated = [];
  for (let i = 0; i + 1 < parts.length; i += 2) if (parts[i] !== 'A') mutated.push(parts[i + 1]);
  if (mutated.length > 0) return bad('R1_MAILBOX_RECORD_MUTATED', `existing mailbox file(s) modified or deleted between H0 and T: ${mutated.slice(0, 5).join(', ')}`);
  // N4: T must itself pass R1 point 2(a)-(d) when T != H0 (same function as the chain, same reason codes).
  if (ref !== h0) {
    if (typeof chainCheck !== 'function') return bad('R1_CHAIN_CHECK_MISSING', 'T differs from H0 and no registration-chain check was supplied (fail closed)');
    const c = chainCheck(h0, ref);
    if (!c || c.ok !== true) return bad(c?.reasonCode ?? 'R1_CHAIN_REFUSED', c?.message ?? 'T does not pass the R1 point 2(b)-(d) registration-chain check');
  }
  // A review record read from any label other than origin/main is not a trusted run (the collector may accept any label; the recorder decides trust).
  if (source !== 'origin/main') return bad('R1_SOURCE_UNTRUSTED', `source ${JSON.stringify(source)} is not origin/main; the run is recorded as NOT trusted`);
  let originMainSha = null;
  if (source === 'origin/main') {
    const anc = git(['merge-base', '--is-ancestor', ref, 'origin/main']);
    if (anc.status !== 0) return bad('R1_REF_NOT_ANCESTOR', `${ref} is not an ancestor of origin/main (or git failed); a review record labelled origin/main must be read at a commit on origin/main`);
    const rp = git(['rev-parse', 'origin/main']);
    const sha = String(rp.stdout ?? '').trim();
    if (rp.status !== 0 || !HEX40.test(sha)) return bad('R1_ORIGIN_MAIN_UNREADABLE', 'cannot read the origin/main sha at run time');
    originMainSha = sha;
  }
  return { version: RUN_VERSION, valid: true, h0, ref, source, originMainSha, reviewsSha256: sha256(reviewsText), headsSha256: sha256(headsText), now };
}

const gitRunner = (repoDir) => (args) => {
  const r = spawnSync('git', ['-C', repoDir, ...args], { encoding: 'utf8' });
  return { status: r.status ?? 128, stdout: r.stdout ?? '' };
};

export function main(argv = process.argv.slice(2)) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const repoDir = arg('--repo-dir');
  if (!repoDir || !arg('--reviews') || !arg('--heads')) { console.error('--repo-dir, --reviews and --heads are required'); return 2; }
  let reviewsText, headsText;
  try { reviewsText = readFileSync(resolve(arg('--reviews')), 'utf8'); headsText = readFileSync(resolve(arg('--heads')), 'utf8'); }
  catch (e) { console.error(`cannot read input: ${e.message}`); return 2; }
  const dir = resolve(repoDir);
  const chainCheck = (h0, ref) => { try { return chainOk(buildChain({ repoDir: dir, h0, head: ref, manifestPath: arg('--manifest-path') ?? DEFAULT_MANIFEST_PATH })); } catch (e) { return { ok: false, reasonCode: 'R1_CHAIN_UNREADABLE', message: e.message }; } };
  const run = recordClosureRun({ h0: arg('--h0'), ref: arg('--ref'), source: arg('--source') ?? arg('--ref'), reviewsText, headsText, now: arg('--now'), git: gitRunner(dir), chainCheck });
  console.log(JSON.stringify(run, null, 2));
  if (!run.valid) console.error(`INVALID: ${run.reasonCode}: ${run.message}`);
  return run.valid ? 0 : 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
