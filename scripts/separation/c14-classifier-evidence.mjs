// C14 evidence: the direct-push classifier result must be IN the record, and internally consistent. Used by validateRecord
// (registration) and the verifier, so a record without it (or with counts that disagree with its lists) is never C14 MET.
// It cannot prove the report was honest (the verifier step re-runs the classifier for that): it refuses absence and inconsistency.
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const REPOS = new Set(['clinic', 'marketplace', 'provider-services', 'backend-components']);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function c14ClassifierErrors(ev) {
  const e = [];
  const m = isObj(ev?.measured) ? ev.measured : {};
  const cnt = {};
  for (const c of ['a', 'b', 'c']) {
    const v = m[`direct_push_class_${c}`];
    if (!Number.isInteger(v) || v < 0) e.push(`classifier: measured.direct_push_class_${c} missing (a C14 record needs the direct-push classifier result)`); else cnt[c] = v;
  }
  const notes = typeof ev?.notes === 'string' ? ev.notes : '';
  const head = /^classifier baseline ([0-9a-f]{64}) rules ([0-9a-f]{64}) report ([0-9a-f]{64}); direct (\d+); B\/C \(repo:sha:class:path, dispositioned marked\): (.*)$/s.exec(notes);
  if (!head) { e.push('classifier: notes lack the baseline id, rules digest, report hash and B/C list'); return e; }
  const entries = head[5] === 'none' ? [] : head[5].split(' ');
  let b = 0; let c = 0; let undisp = 0;
  for (const x of entries) {
    const p = x.split(':'); const disp = p[p.length - 1] === 'dispositioned'; if (disp) p.pop();
    const [repo, sha, cls, ...rest] = p; const path = rest.join(':');
    if (!REPOS.has(repo) || !HEX40.test(sha ?? '') || !['B', 'C'].includes(cls) || path.length === 0) { e.push(`classifier: malformed B/C entry "${x.slice(0, 80)}" (needs repo, 40-hex sha, class, path)`); continue; }
    if (cls === 'B') b += 1; else { c += 1; if (disp) e.push(`classifier: class C entry ${sha.slice(0, 12)} cannot be dispositioned`); }
    if (!disp) undisp += 1;
  }
  if (cnt.b !== undefined && cnt.b !== b) e.push(`classifier: direct_push_class_b ${cnt.b} differs from ${b} listed B shas`);
  if (cnt.c !== undefined && cnt.c !== c) e.push(`classifier: direct_push_class_c ${cnt.c} differs from ${c} listed C shas`);
  if (typeof m.new_direct_code_pushes === 'number' && m.new_direct_code_pushes < undisp) e.push(`classifier: new_direct_code_pushes ${m.new_direct_code_pushes} is below the ${undisp} undispositioned B/C pushes listed`);
  return e;
}
