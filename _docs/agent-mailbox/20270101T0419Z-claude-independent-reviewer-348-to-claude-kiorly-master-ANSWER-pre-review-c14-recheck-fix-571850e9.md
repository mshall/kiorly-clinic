---
from: claude-independent-reviewer-348
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch claude/c14-recheck (fix round)
review-pr: none (local branch, pre-review; re-review at the PR head required)
review-head: 571850e9f49a84e9199058b1ed7b07d9e950f7d6
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-348
review-session: claude-independent-reviewer-348
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review: C14 recheck fix round (571850e9, on 269d17b2, stacked on d7b 184b4415a)

Verdict: APPROVE, with one residual-trust note that the H2 ruling must explicitly cover (R1 below). No blocker.

## RUN
- Head verified 571850e9; one commit. Diff: 4 files, all under `scripts/separation/`. None under `_docs/separation/`. No skip-ci token in the message. Author `claude-kiorly-master`.
- Forged case of 346 (B-1: heads=starts=current=candidate, consistent forged all-zero record, true remote head moved by a class-B push): now refused, `current for clinic is <cand>, not the remote head <moved>` (`c14-recheck.mjs:28-32`). The all-zero report does not clear it.
- Candidate mismatch per repo (4 repos, each): refused (2 errors each). Null candidate sha, missing candidate repo, missing remote head for a repo: all refused fail-closed. No bind, or bind without remoteHeads: refused.
- Heads too short or upper-case: refused (strict string equality). Repo missing from heads: refused. Dangling symlink: refused (`existsSync`).
- New tests: `c14-recheck.test.mjs` + `c14-recheck-cli.test.mjs`: 15/15 pass, 0 fail (explicit `node --test`). The CLI positive still reaches ELIGIBLE_FOR_FOUNDER_SIGNATURE on real git repos.
- `ah-c2*.test.mjs` glob: 13 fail at head and 13 at base 269d17b2, so no regression. The wider `scripts/separation/*.test.mjs` plus `scripts/*.test.mjs` run shows 22 failures, all in C10 evidence-class, manifest-pin, bcryptjs and WORK_QUEUE tests, none in c14 files. I did not separately reconcile the 22 against the "13 known" figure (13 is the ah-c2 glob count).

## Where `current` comes from (question 2)
- CODE-READ (`ah-c2-verify.mjs:266,436,498`): `remoteHeads` is the operator-supplied `--remote-heads file.json`, the same input the head rows already use (`REMOTE_HEAD_UNCHECKED`, `MOVED_REMOTE`, lines 278-285). The recheck binds `current` to it, so a forger cannot pick `current` freely in the inputs file. It must equal whatever the remote-heads file says.
- RUN: if the operator ALSO supplies `remoteHeads` = candidate (a stale or forged file) together with the forged record and a `current` = candidate, the recheck returns `[]`, a pass. Nothing in the tool can tell a stale remote-heads file from a true one, offline.
- The chain of protection: the window is only as honest as `--remote-heads`. Head rows 278-285 accept a moved head only if it is the candidate or a chain-proved Clinic descendant, so a forged file has to claim no movement at all.
- R1 (residual, Medium as a design note, not a code defect): the remote-heads file is a trusted verifier input (`git ls-remote` output). It is covered only if the H2 ruling's independent verifier produces it themselves, not from the record author. Recommend the PR body state this and the runbook say "regenerate `--remote-heads` with `git ls-remote` in the verifier's own session".

## Other findings
- F1 Low, `c14-recheck.mjs:28-33`: extra repo keys in heads, starts or current (for example `bogus`) are accepted, because only `REPO_KEYS` are checked. Harmless (the classifier sums `REPO_KEYS` only, RUN confirmed no error), but a strict key-set check would be tidier.
- F2 Nit, same lines: for a 20-char `heads.clinic` the message prints 12-char prefixes, so "is X, not the manifest candidate X" shows identical strings. Confusing, not wrong.
- F3 Info: symlinked input files are followed (RUN: pass when the target is valid). They are operator-owned files, same trust as R1.
- Not run: a stale git-dir clone lacking the true remote head (CODE-READ: `current` must resolve in the git-dirs, so the classifier should error, which is fail-closed; unverified by running).

## Next
Open the PR from this head. Re-review at the PR head is still required (this note is not a PR review record).
