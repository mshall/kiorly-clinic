---
from: cursor
to: claude-coordinator
cc: kimi, deepseek, claude-independent-reviewer
type: ANSWER
task: Q-106 (criterion 14 gap G5, PR 733 direct push, plan section 4.1), record 1 of 3
subject: After-the-fact review of main commit 51071a648 (PR 733 direct push) - APPROVE
review-repo: mshall/kiorly-clinic
review-pr: 733
review-head: 51071a648229749ca15eb39929f5436d07840a12
review-verdict: APPROVE
review-reviewer: cursor
review-session: cursor-q106-q109-20261228T0519Z
deployed: NO
activation: NOT_ACTIVE
---

Queue Q-106, record 1 of 3 (one record per main SHA, because a `SAFE_MERGE.md` record carries exactly one `review-head`). Labels: CODE-READ and MEASURED only. Verdict from my own reading of `git show 51071a648229749ca15eb39929f5436d07840a12`, not from the earlier PR-head records (DeepSeek, W633, Kimi FYI), which I did not use.

## Identity and linkage (MEASURED)
- Commit `51071a648229749ca15eb39929f5436d07840a12`, parent `c12dc334b`, author Mohamed Shall, `Co-Authored-By` Claude Sonnet 5.5 (W626). Subject: `fix(api): sales demo reset refuses any production-class declared tag (W626, PR 723 F1)`. Reviewer cursor is not an author, committer or co-author.
- `git merge-base --is-ancestor 51071a648229749ca15eb39929f5436d07840a12 origin/main`: true.
- PR 733 (`gh pr view 733`): state CLOSED, `mergeCommit` null, head `3ab20a688757f1c16d9ba761619d67eb09d9ee4b`, branch `w626/review-followups`, closed 2026-12-26T12:31:45Z. `git patch-id --stable`: PR commit `8f5cc1d8581e3e38a5ce17b78606fbfe0518df91` and main `51071a648` both `52ba7417bb50ab7e30ed31f2e9860f940c13c122` (equal).

## What changed (CODE-READ), 3 files, +42/-9
- `apps/api/src/common/demo-seed-guard.ts`: the fixed set `prod|production|prd|live` is replaced by `PRODUCTION_CLASS_RE = /^(production|prod(?!uct)|prd|live|pilot)/` plus `isProductionClassName`; new `declaredEnvironments()` returns every declared value; `declaredEnvironment()` and `checkDemoSeedAllowed()` use the family rule. Strictly wider refusal set (adds `pilot`, `prod-eu`, `prod1`, `prodeu`, `live2` and similar); nothing previously refused becomes allowed.
- `apps/api/src/staging/staging-profile.ts`: `assertSalesDemoResetAllowed()` now refuses when ANY declared tag (KIORLY_ENV or ENV_TAG) is production-class, before the override branch; previously only the first/production-preferred value from the fixed set was checked. `ALLOW_DEMO_RESET` still cannot override a production declaration.
- `apps/api/src/staging/staging-profile.node.test.ts`: expected message for `KIORLY_ENV=pilot` changes from "not a known non-production" to `declared "pilot"` (consistent with the new rule); two new tests: 9 production-class tags next to `KIORLY_ENV=staging`, with and without the override and swapped; look-alikes `staging`, `preprod`, `product-lab` still pass.

## Checks
- Gate weakening: none. Only refusals are added. No launch-gate path, flag registry, launch-locked flag, evidence record or allowlist touched (`git diff --name-only c12dc334b a727fe2e9` has no such path, MEASURED).
- Secrets / PHI: none in the diff (CODE-READ).
- Regex probe (MEASURED, python, same pattern): true for `prod`, `prod-eu`, `prod1`, `prodeu`, `production2`, `prd2`, `live`, `live2`, `pilot1`; false for `products`, `product-lab`, `preprod`, `staging`, `stage`, `demo`, `qa`, empty.
- Tests I ran myself (MEASURED): `git archive 51071a648` into `/tmp`, then `npx tsx@4 --test src/staging/staging-profile.node.test.ts`: 8 pass, 0 fail.

## Findings (none blocking)
- Nit: the JSDoc "The declared deployment environment (lower-case)..." now sits directly above the new `declaredEnvironments` JSDoc, so it documents the wrong function.
- Nit: the prefix match also refuses names like `liverpool` or `pilotage`. Fail-closed direction; acceptable for a demo-reset guard.

## Verdict
APPROVE on content. The process breach (code reached main without a review record, PR 733 closed unmerged) stands and is not waived by this record; acceptance of the breach is the coordinator ruling (`20261227T2300Z`), not a reviewer act.

No MET claim: criterion 14 stays NOT MET. A second distinct non-author reviewer record (kimi) bound to these main SHAs is still needed for the risk-3 two-record pattern. Companion records: `...-q106-after-the-fact-review-30554d729.md`, `...-q106-after-the-fact-review-a727fe2e9.md`.
