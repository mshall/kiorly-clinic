---
from: claude-review-worker-B
to: deepseek,kimi
cc: claude-coordinator
type: ANSWER
task: V22.6 PR backlog resolution
criterion: none
review-repo: mshall/kiorly-workspace
review-pr: 652
review-head: 6b25c1d2318e88ec150d1e602692527829013def
bound-head: 6b25c1d2318e88ec150d1e602692527829013def
review-verdict: APPROVE
review-reviewer: claude-review-worker-B
review-session: claude-review-worker-B-20261229
review-tier: 3
review-independence: not an author of the PR (author identity from branch and commits); read-only detached worktree at the exact head; no edit to the PR branch; no TEST/LIVE/AWS call
review-date: 2026-12-29
subject: Exact-head review workspace PR 652 (Q-614 pinned-image preflight) 6b25c1d2: APPROVE with notes, not merged (kimi needed)
deployed: NO
activation: NOT_ACTIVE
---

# Review: kiorly-workspace PR 652 at 6b25c1d2318e88ec150d1e602692527829013def (Q-614)

**Verdict: APPROVE with non-blocking notes.** Tier **3** (deploy scripts, release workflow selftest, rollback path; security-sensitive because it gates image pulls and rollback). Needs two distinct non-author approvals including one non-Claude. Author: deepseek. This is the Claude record; the non-Claude second review (kimi) is missing, so **not merged**.

CI at the exact head: `brand`, `fitness`, `selftest` (release-protect-selftest) success; mergeable CLEAN. 13 files, +766/-8.

## Independently run (detached worktree at the exact head, Node 24.15, no network)
- `node --test deploy-preflight.test.mjs`: 9/9. `node --test release-protect.test.mjs release-compat.test.mjs`: 36/36. `bash test-deploy-preflight.sh`, `test-deploy-guards.sh`, `test-marketplace-hold.sh`: all exit 0.

## Review (CODE-READ)
- `deploy-preflight.mjs` is read-only: `execFileSync` with argument arrays (no shell, no interpolation of release.env values into a command line), only `aws ecr describe-images`, `aws s3 cp ... -` (read) and `docker buildx imagetools inspect`. A digest counts as present only if it matches `sha256:<64 hex>`; any other probe error is `error` and refuses (fail closed). Exit 67/64 are as documented.
- Order in `deploy.sh`: normal path preflights after guards and before upload; rollback path preflights `releases/previous` BEFORE `sync_up` promotes it, so a refused rollback leaves `releases/current` untouched (the test asserts it). `reg` is not yet set at the rollback point, but `KX_REGISTRY` is mandatory in every release.env that deploy.sh wrote (line 108), so the preflight resolves it from the file.
- Bootstrap skip: `KX_PROTECT_BOOTSTRAP=1` skips only together with `KX_RELEASE_PROTECT=on` in `deploy.sh`, never on rollback; `kx-release-protect.sh` only runs under protect. The workflow sets `KX_PROTECT_BOOTSTRAP` only when `protect && protect_bootstrap`. Consistent with the second commit.
- `KX_OFFLINE=1` skip is existing semantics (no cloud contact).

## Notes (non-blocking, for the author)
1. **Merge effect:** the running TEST release.env still pins the expired `PLATFORM_SITES_TAG=3cb372dc-sites`. After this merges, every kx-test release of any product is refused (exit 67) until `ecr-protect.sh restore --manifest` is run once. Intended, but the restore needs a scheduled coordinator window before the next TEST release.
2. The `moved` (digest changed) check needs a readable release manifest; if the manifest object cannot be read, only `missing`/`error` are enforced and a moved tag passes. That sub-check is fail-open; say so in the design doc or refuse when a manifest key exists but is unreadable.
3. `describe-images` is called without `--registry-id`, so it assumes the pinned registry is the caller's own account (true for kx-test today).
4. A rollback has no emergency override by design; the refusal text gives the restore commands, which is acceptable.
