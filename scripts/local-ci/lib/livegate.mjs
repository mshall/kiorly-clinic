// Live evaluation of the fail-closed merge gate: reads the live PR or branch tip (injectable, read only), recomputes the required
// classes and the merge tree locally, and asks the pure `decide`. Shared by `kci gate` and `kci merge` so there is ONE decision path.
import path from 'node:path';
import { git, isSha } from './util.mjs';
import { profileFor, configVersion } from './config.mjs';
import { readRegistry, readEvidence, verifyChecksums, evidencePath } from './evidence.mjs';
import { prLive, branchTip } from './github.mjs';
import { select } from './affected.mjs';
import { decide } from './gate.mjs';
import { mergeTreeOf, changedFiles } from './runner.mjs';

/** { res:{allow,problems}, live, required } ; never throws: any read failure ends in a DENY. */
export function evaluateGate({ cfg, repo, pr, branch, h, gh = { prLive, branchTip }, now = Date.now() }) {
  const prof = profileFor(cfg, repo);
  let live = null; let required = []; let mt = null;
  if (branch) { // branch tip (post-merge audit): full required set, identity = the tip tree
    try { const head = gh.branchTip(repo, branch); live = { kind: 'branch', state: 'open', head, baseSha: '', author: null, sameRepo: true }; git(prof.localClone, ['fetch', '--quiet', 'origin']); mt = git(prof.localClone, ['rev-parse', `${head}^{tree}`]).stdout.trim() || null; required = prof.required ?? []; } catch { live = null; }
  } else {
    try { const p = gh.prLive(repo, Number(pr)); live = { kind: 'pr', state: p.merged ? 'merged' : p.state, head: p.head, baseSha: gh.branchTip(repo, p.baseRef), author: p.author, sameRepo: p.headRepo === p.baseRepo, baseRef: p.baseRef }; } catch { live = null; } // offline or API error: the gate denies
    if (live && isSha(live.head) && isSha(live.baseSha)) {
      git(prof.localClone, ['fetch', '--quiet', 'origin']);
      mt = mergeTreeOf(prof.localClone, live.baseSha, live.head);
      required = select(changedFiles(prof.localClone, live.baseSha, live.head), prof).classes;
    }
  }
  const res = decide({
    repo, live, required, registry: readRegistry(h), configVersion: configVersion(prof), mergeTreeNow: mt, trustedAuthors: prof.trustedAuthors ?? [], now,
    maxAgeMs: (cfg.maxEvidenceAgeHours ?? 24) * 3600e3,
    readEvidence: (cls) => readEvidence(repo, live.head, cls, h),
    checksumProblems: (rec) => verifyChecksums(rec, path.dirname(evidencePath(repo, rec.head, rec.class, h))),
  });
  return { res, live, required };
}
