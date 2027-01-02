// H3: verify-time recheck of the C14 classifier result. The record carries counts and a report hash; those can be forged together
// (an internally consistent all-zero report passes c14ClassifierErrors). Here the verifier RE-RUNS the classifier module (no copy) on the
// pinned inputs and compares report hash and class counts with the record. Fail closed: any missing input, unreadable repo, classifier
// error or mismatch returns errors (= NOT_MET), never an empty list by accident.
import { mkdtempSync, readFileSync, rmSync, existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { main as classify, REPO_KEYS } from './c14-direct-push-classifier.mjs';

// inputs: file paths {heads, starts, gitDirs, current, declared?, dispositions?, attrCache?}; attrCache => offline (--no-gh)
// bind: { candidate: manifest.candidate, remoteHeads, historicalStart? }. Two windows: the prospective window starts AT the candidate, so
// heads must equal the manifest candidate SHA of every repo; the historical window starts at the declared pinned historicalStart
// (bind.historicalStart = { repo: 40-hex }, from declared.repos.<k>.historicalStart), so starts must equal that exact pin and never the
// candidate. Without bind.historicalStart the legacy binding (starts == candidate) applies, which refuses a two-window record. `current` must equal the remote head
// the verifier is judging (which the head rows then require to be the candidate or the chain-proved Clinic descendant).
// The verifier's own declared file: the only file the pins (and accepted direct pushes) may come from. opts.declaredPath exists for tests only.
export const OWN_DECLARED_PATH = fileURLToPath(new URL('../../_docs/separation/ah-c2-c14-declared.json', import.meta.url));
const sameFile = (a, b) => { try { return realpathSync(a) === realpathSync(b); } catch { return false; } };
export function c14RecheckErrors(ev, inputs, run = classify, bind = null, opts = {}) {
  const fail = (m) => [`recheck: ${m}`];
  const need = ['heads', 'starts', 'gitDirs', 'current'];
  if (!inputs || typeof inputs !== 'object') return fail('no recheck inputs (heads, starts, git-dirs, current) were given');
  for (const k of need) if (typeof inputs[k] !== 'string' || !existsSync(inputs[k])) return fail(`input ${k} is missing or unreadable (a starts.json and pinned --current are required)`);
  // the pins come from the declared file the inputs name (the caller, ah-c2-verify, passes only candidate and remote heads): when any repo
  // declares a historicalStart, starts are bound to the declared pins (a repo without one is refused), never to the candidate
  if (bind && typeof bind === 'object' && bind.historicalStart === undefined && typeof inputs.declared === 'string' && existsSync(inputs.declared)) {
    let d; try { d = JSON.parse(readFileSync(inputs.declared, 'utf8')); } catch { return fail('declared file is not readable JSON'); }
    if (REPO_KEYS.some((r) => d?.repos?.[r]?.historicalStart !== undefined)) bind = { ...bind, historicalStart: Object.fromEntries(REPO_KEYS.map((r) => [r, d?.repos?.[r]?.historicalStart])) };
  }
  const cand = bind?.candidate?.repos; const rh = bind?.remoteHeads;
  if (!cand || typeof cand !== 'object' || !rh || typeof rh !== 'object') return fail('no manifest candidate or remote heads to bind the inputs to');
  if (typeof inputs.declared === 'string' && !sameFile(inputs.declared, opts?.declaredPath ?? OWN_DECLARED_PATH)) return fail('inputs.declared is not the verifier\'s own declared file; pins cannot come from another path');
  const bound = [];
  for (const k of ['heads', 'starts', 'current']) {
    let j; try { j = JSON.parse(readFileSync(inputs[k], 'utf8')); } catch { return fail(`input ${k} is not readable JSON`); }
    for (const r of REPO_KEYS) {
      const want = cand[r]?.sha; const have = j?.[r];
      if (typeof want !== 'string' || !want) return fail(`manifest candidate has no sha for ${r}`);
      const pinned = k === 'starts' && bind.historicalStart !== undefined;
      const expect = k === 'current' ? rh[r] : pinned ? bind.historicalStart?.[r] : want;
      if (pinned && (!/^[0-9a-f]{40}$/.test(expect ?? '') || expect === want)) { bound.push(`recheck: declared historicalStart for ${r} is missing, not 40 hex, or equals the candidate`); continue; }
      if (typeof expect !== 'string' || have !== expect) bound.push(`recheck: ${k} for ${r} is ${String(have).slice(0, 12)}, not the ${k === 'current' ? 'remote head' : pinned ? 'declared historical start' : 'manifest candidate'} ${String(expect).slice(0, 12)}`);
    }
  }
  if (bound.length) return bound;
  const m = /^classifier baseline ([0-9a-f]{64}) rules ([0-9a-f]{64}) report ([0-9a-f]{64});/.exec(typeof ev?.notes === 'string' ? ev.notes : '');
  if (!m) return fail('record notes carry no report hash to compare');
  const dir = mkdtempSync(join(tmpdir(), 'c14-recheck-'));
  try {
    const out = join(dir, 'report.json');
    const argv = ['--heads', inputs.heads, '--starts', inputs.starts, '--git-dirs', inputs.gitDirs, '--current', inputs.current, '--out', out];
    for (const [f, k] of [['--declared', 'declared'], ['--dispositions', 'dispositions'], ['--attr-cache', 'attrCache']]) if (inputs[k]) argv.push(f, resolve(inputs[k]));
    if (inputs.attrCache) argv.push('--no-gh');
    const rc = run(argv);
    if (rc !== 0 || !existsSync(out)) return fail(`classifier exited ${rc} without a report`);
    const text = readFileSync(out, 'utf8');
    const rep = JSON.parse(text); const per = rep?.prospective?.per;
    const sum = (c) => REPO_KEYS.reduce((n, k) => n + (per[k][c] ?? 0), 0);
    const errs = [];
    const hash = createHash('sha256').update(text).digest('hex');
    if (hash !== m[3]) errs.push(`recheck: report hash ${hash.slice(0, 12)} differs from the recorded ${m[3].slice(0, 12)}`);
    if (rep?.baseline?.baselineId !== m[1]) errs.push('recheck: recorded baseline id differs from the re-run baseline');
    if (rep?.baseline?.rulesDigest !== m[2]) errs.push('recheck: recorded rules digest differs from the re-run rules digest');
    for (const c of ['A', 'B', 'C']) {
      const got = sum(c); const want = ev.measured?.[`direct_push_class_${c.toLowerCase()}`];
      if (!Number.isInteger(got) || got !== want) errs.push(`recheck: class ${c} recomputed ${got} differs from the recorded ${want}`);
    }
    // registration-only class R: an absent record field reads as 0, so a record that hides R rows fails here
    const gotR = sum('R'); const wantR = ev.measured?.direct_push_class_r ?? 0;
    if (gotR !== wantR) errs.push(`recheck: registration-only class R recomputed ${gotR} differs from the recorded ${wantR}`);
    const recList = (rep?.prospective?.registrationRecords ?? []).map((v) => `${v.repo}:${v.sha}:${v.topRule}:${v.topPath}`);
    const noteList = String(ev.notes ?? '').includes(' | registration-only ') ? String(ev.notes).split(/ \| registration-only \([^)]*\): /)[1] : 'none';
    const noteSet = noteList === 'none' ? [] : noteList.split(' ');
    if (recList.length !== noteSet.length || recList.some((x, i) => x !== noteSet[i])) errs.push('recheck: the registration-only list in the record notes differs from the recomputed list');
    return errs;
  } catch (e) {
    return fail(`classifier recomputation failed (${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)})`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
// CLI helper for the verifier: --c14-recheck inputs.json (paths inside are resolved relative to the file)
export function makeRecheck(inputsFile, run = classify, opts = {}) {
  let inputs = null;
  try { const base = resolve(inputsFile, '..'); inputs = JSON.parse(readFileSync(inputsFile, 'utf8')); for (const k of Object.keys(inputs)) if (typeof inputs[k] === 'string') inputs[k] = resolve(base, inputs[k]); } catch { inputs = null; }
  return (ev, bind) => c14RecheckErrors(ev, inputs, run, bind, opts);
}
