// H3: verify-time recheck of the C14 classifier result. The record carries counts and a report hash; those can be forged together
// (an internally consistent all-zero report passes c14ClassifierErrors). Here the verifier RE-RUNS the classifier module (no copy) on the
// pinned inputs and compares report hash and class counts with the record. Fail closed: any missing input, unreadable repo, classifier
// error or mismatch returns errors (= NOT_MET), never an empty list by accident.
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { main as classify, REPO_KEYS } from './c14-direct-push-classifier.mjs';

// inputs: file paths {heads, starts, gitDirs, current, declared?, dispositions?, attrCache?}; attrCache => offline (--no-gh)
export function c14RecheckErrors(ev, inputs, run = classify) {
  const fail = (m) => [`recheck: ${m}`];
  const need = ['heads', 'starts', 'gitDirs', 'current'];
  if (!inputs || typeof inputs !== 'object') return fail('no recheck inputs (heads, starts, git-dirs, current) were given');
  for (const k of need) if (typeof inputs[k] !== 'string' || !existsSync(inputs[k])) return fail(`input ${k} is missing or unreadable (a starts.json and pinned --current are required)`);
  const m = /^classifier baseline [0-9a-f]{64} rules [0-9a-f]{64} report ([0-9a-f]{64});/.exec(typeof ev?.notes === 'string' ? ev.notes : '');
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
    const per = JSON.parse(text)?.prospective?.per;
    const sum = (c) => REPO_KEYS.reduce((n, k) => n + per[k][c], 0);
    const errs = [];
    const hash = createHash('sha256').update(text).digest('hex');
    if (hash !== m[1]) errs.push(`recheck: report hash ${hash.slice(0, 12)} differs from the recorded ${m[1].slice(0, 12)}`);
    for (const c of ['A', 'B', 'C']) {
      const got = sum(c); const want = ev.measured?.[`direct_push_class_${c.toLowerCase()}`];
      if (!Number.isInteger(got) || got !== want) errs.push(`recheck: class ${c} recomputed ${got} differs from the recorded ${want}`);
    }
    return errs;
  } catch (e) {
    return fail(`classifier recomputation failed (${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)})`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
// CLI helper for the verifier: --c14-recheck inputs.json (paths inside are resolved relative to the file)
export function makeRecheck(inputsFile, run = classify) {
  let inputs = null;
  try { const base = resolve(inputsFile, '..'); inputs = JSON.parse(readFileSync(inputsFile, 'utf8')); for (const k of Object.keys(inputs)) if (typeof inputs[k] === 'string') inputs[k] = resolve(base, inputs[k]); } catch { inputs = null; }
  return (ev) => c14RecheckErrors(ev, inputs, run);
}
