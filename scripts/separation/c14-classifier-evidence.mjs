// C14 evidence: the direct-push classifier result must be IN the record, and internally consistent. Used by validateRecord
// (registration) and the verifier, so a record without it (or with counts that disagree with its lists) is never C14 MET.
// It cannot prove the report was honest (the verifier step re-runs the classifier for that): it refuses absence and inconsistency.
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const REPOS = new Set(['clinic', 'marketplace', 'provider-services', 'backend-components']);
import { REGISTRATION_RULE_IDS, MAILBOX_DIR } from './c14-direct-push-classifier.mjs';
const REG_MARK = ' | registration-only (repo:sha:rule:path, not violations, each listed): ';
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
  const at = head[5].indexOf(REG_MARK);
  const bcText = at < 0 ? head[5] : head[5].slice(0, at);
  const regText = at < 0 ? null : head[5].slice(at + REG_MARK.length);
  const entries = bcText === 'none' ? [] : bcText.split(' ');
  let b = 0; let c = 0; let undisp = 0;
  for (const x of entries) {
    const p = x.split(':'); const disp = p[p.length - 1] === 'dispositioned'; if (disp) p.pop();
    const [repo, sha, cls, ...rest] = p; const path = rest.join(':');
    if (!REPOS.has(repo) || !HEX40.test(sha ?? '') || !['B', 'C'].includes(cls) || path.length === 0) { e.push(`classifier: malformed B/C entry "${x.slice(0, 80)}" (needs repo, 40-hex sha, class, path)`); continue; }
    if (cls === 'B') b += 1; else { c += 1; if (disp) e.push(`classifier: class C entry ${sha.slice(0, 12)} cannot be dispositioned`); }
    if (!disp) undisp += 1;
  }
  // registration-only class R (additional, never a violation): each record is listed by repo, sha, rule and path; the count must equal the list
  const bcKeys = new Set(entries.map((x) => x.split(':').slice(0, 2).join(':')));
  const regEntries = regText === null ? null : regText === 'none' ? [] : regText.split(' ');
  const recR = m.direct_push_class_r;
  if (regEntries === null) { if (recR !== undefined && recR !== 0) e.push(`classifier: direct_push_class_r ${recR} has no registration list in the notes`); }
  else {
    if (!Number.isInteger(recR) || recR < 0) e.push('classifier: measured.direct_push_class_r missing (the notes carry a registration list)');
    else if (recR !== regEntries.length) e.push(`classifier: direct_push_class_r ${recR} differs from ${regEntries.length} listed registration records`);
    const seen = new Set();
    for (const x of regEntries) {
      const [repo, sha, rule, ...pp] = x.split(':'); const path = pp.join(':');
      if (!REPOS.has(repo) || !HEX40.test(sha ?? '') || !REGISTRATION_RULE_IDS.includes(rule) || !path.startsWith(MAILBOX_DIR)) { e.push(`classifier: malformed registration entry "${x.slice(0, 80)}" (needs repo, 40-hex sha, rule, mailbox path)`); continue; }
      const key = `${repo}:${sha}`;
      if (seen.has(key)) e.push(`classifier: duplicate registration entry ${sha.slice(0, 12)}`);
      seen.add(key);
      if (bcKeys.has(key)) e.push(`classifier: registration entry ${sha.slice(0, 12)} is also listed as B/C`);
    }
  }
  if (cnt.b !== undefined && cnt.b !== b) e.push(`classifier: direct_push_class_b ${cnt.b} differs from ${b} listed B shas`);
  if (cnt.c !== undefined && cnt.c !== c) e.push(`classifier: direct_push_class_c ${cnt.c} differs from ${c} listed C shas`);
  if (typeof m.new_direct_code_pushes === 'number' && m.new_direct_code_pushes < undisp) e.push(`classifier: new_direct_code_pushes ${m.new_direct_code_pushes} is below the ${undisp} undispositioned B/C pushes listed`);
  return e;
}
