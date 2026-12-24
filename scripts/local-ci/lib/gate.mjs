// Fail-closed merge qualification. `decide` is pure: every input is passed in, so every denial reason is unit-tested.
// ALLOW only when, for EVERY required class, a signed evidence record exists whose commit, base, merge tree and config version are
// exactly the live ones. Anything missing, stale, unsigned, revoked, tampered, expired or unverifiable denies.
import { verifySignature } from './evidence.mjs';

export function decide({ repo, live, required, readEvidence, registry, configVersion, mergeTreeNow, checksumProblems = () => [], trustedAuthors = [], now = Date.now(), maxAgeMs = 24 * 3600e3 }) {
  const p = [];
  if (!live) return { allow: false, problems: ['LIVE_STATE_UNAVAILABLE: cannot verify the live PR (offline or API error): denied'] };
  const isPr = live.kind !== 'branch'; // a branch tip (post-merge audit of main) has no PR, no author and no base
  if (isPr && live.state !== 'open') p.push(`PR_NOT_OPEN: ${live.state}`);
  if (isPr && !live.sameRepo) p.push('FORK_OR_FOREIGN_HEAD: only same-repository heads are qualified');
  if (isPr && !trustedAuthors.includes(live.author)) p.push('AUTHOR_NOT_TRUSTED');
  if (!live.head || (isPr && !live.baseSha)) p.push('LIVE_REFS_MISSING');
  if (!mergeTreeNow) p.push('MERGE_TREE_UNAVAILABLE: cannot compute the merge tree (conflict or missing objects)');
  if (!Array.isArray(required) || required.length === 0) p.push('NO_REQUIRED_CLASSES: nothing to qualify, denied');
  for (const cls of required ?? []) {
    const rec = readEvidence(cls);
    if (!rec) { p.push(`NO_EVIDENCE: ${cls}`); continue; }
    for (const s of verifySignature(rec, registry)) p.push(`${s}: ${cls}`);
    if (rec.repo !== repo) p.push(`EVIDENCE_REPO_MISMATCH: ${cls}`);
    if (rec.class !== cls) p.push(`EVIDENCE_CLASS_MISMATCH: ${cls}`);
    if (rec.head !== live.head) p.push(`EVIDENCE_STALE_HEAD: ${cls} is for ${String(rec.head).slice(0, 8)}, live head is ${String(live.head).slice(0, 8)}`);
    if (rec.base !== live.baseSha) p.push(`EVIDENCE_STALE_BASE: ${cls} was qualified against another base`);
    if (rec.mergeTree !== mergeTreeNow) p.push(`EVIDENCE_STALE_MERGE_TREE: ${cls}`);
    if (rec.configVersion !== configVersion) p.push(`EVIDENCE_CONFIG_CHANGED: ${cls}`);
    if (rec.result !== 'PASSED') p.push(`EVIDENCE_RESULT_NOT_PASSED: ${cls} is ${rec.result}`);
    if (rec.treeClean !== true) p.push(`EVIDENCE_DIRTY_TREE: ${cls}`);
    if ((rec.steps ?? []).some((s) => s.status !== 'PASS')) p.push(`EVIDENCE_STEP_NOT_PASS: ${cls}`);
    const age = now - Date.parse(rec.finishedAt);
    if (!(age >= 0 && age <= maxAgeMs)) p.push(`EVIDENCE_EXPIRED_OR_FROM_FUTURE: ${cls}`);
    for (const c of checksumProblems(rec)) p.push(c);
  }
  return { allow: p.length === 0, problems: p };
}
