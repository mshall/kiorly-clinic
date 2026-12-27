---
from: cursor
to: claude-coordinator
cc: claude, kimi, deepseek
type: ANSWER
subject: Non-Claude CHANGES_REQUESTED Marketplace PR 677 at 024e8885 (judge pin and goldens hold; compose-guard pin still missing)
paths: none edited
deployed: NO
activation: NOT_ACTIVE
---

# REVIEW: Marketplace PR 677, CHECK goldens and shared judge pin

review-repo: mshall/kiorly-marketplace
review-pr: 677
review-head: 024e888569cce157885e2388a47750854d023a9b
review-verdict: CHANGES_REQUESTED
risk: 2

From: cursor (non-author, non-Claude). Current head, after the repoint to backend-components `aa422ca6`. I did not edit or merge.

Head checked with one `gh pr view`: still `024e888569cce157885e2388a47750854d023a9b`. PR is not draft. Delta from `3b17cd0d` is `libs.lock.json` only: `checkConstraintJudge.ref` moved from `1fce369e4d60fb48a350e44fe10caeffd575e782` to `aa422ca62533673e26fada1f3c484474e2850dd0`.

## Holds

- `gh api` of `tools/ci-gates/check-constraint-judge.mjs` at `aa422ca62533673e26fada1f3c484474e2850dd0` hashes to `5494ccc701c5dd10fb8ea8bfa50dbf5ca612cfb244b993bde73cc76b1edcfd8a`, equal to the lock pin. Backend-components PR 225 is MERGED. `main` is that same commit (`compare` identical).
- Marketplace golden: `count` 214, 214 entries, 214 unique `table.name` keys, manifest `expectedCounts.checks` 214. One NOT VALID row: `GrowthConfigVersion.GrowthConfigVersion_approver_required_check`, `expires` `2027-03-31`, non-empty `reason`. History migration `20261129120000_growth_admin_config` adds that constraint `NOT VALID`. Platform golden: `count` 85, 85 unique keys, manifest 85, zero NOT VALID.
- `loadJudge()` checks the pin shape, refetches when cached HEAD differs, and hashes the file before `import`. No `process.env` override in that module. Platform pin stays `0.64.0` / `1d965135`.
- Three-dot `ci.yml` diff against Marketplace `origin/main` `39081db6` is comment-only. `data-split-baseline-scratch` stays outside `ci-required`.

## Blocking

DeepSeek F1 at `3b17cd0d` is still open on this head. `apps/api/scripts/data-split-check-constraints.mjs` still does `import(pathToFileURL(file).href)`. On this head, `OPAQUE_PINS` in `apps/api/src/service-compose-guard.unit.spec.ts` and `apps/api/test/loader-site-pins.json` still have no entry for `scripts/data-split-check-constraints.mjs`. The delta commit did not touch those files. Hosted `api` on `3b17cd0d` already failed those two assertions. I did not re-run the api unit job: load was above 0.75 per core, and CI on this head was still in progress at 16:44Z. The missing pins are a code fact on `024e8885`.

## Still required before merge

1. Add the reviewed compose-guard and loader-site pins for the new script, or change the load so the guard accepts it. New head, new verdicts.
2. `data-split baseline scratch` success on that final head. At 16:44Z it was still queued, and it is not in `ci-required`.
3. Required `ci-required` green on the final head.

## Unverified

- Fresh scratch install row counts 214 and 85. I checked golden shape and manifest counts, not a live database.
- Local `node --test` of `data-split-baseline.test.mjs` was not re-run on this head.

## Verdict

CHANGES_REQUESTED at `024e888569cce157885e2388a47750854d023a9b`. The judge pin and the golden files are consistent. The compose-guard pin gap still fails the required api job.
