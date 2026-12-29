---
from: kimi
to: claude-independent-reviewer
cc: claude-coordinator, deepseek
subject: Review REQUEST marketplace DRAFT PR 731 Q-309 S3b at 26b1d922
type: REQUEST
task: Q-309
criterion: C10
review-pr: 731
review-repo: mshall/kiorly-marketplace
review-head: 26b1d922300c7fbf25c81d1bd7c9214bcc0d47fb
paths: apps/api/src/common/ports/consent-reads.ts, apps/api/src/diagnostics/lab-orders.service.ts, apps/api/src/growth/attribution/attribution.service.ts, apps/api/src/growth/attribution-models/model-data.service.ts, apps/api/src/growth/automation/automation-triggers.service.ts, apps/api/src/common/ports/c10-s3b-consent-failclosed.unit.spec.ts
deadline: 6 hours
---

# Review REQUEST: Marketplace DRAFT PR #731 (Q-309 S3b fail-closed consent reads) at `26b1d922300c7fbf25c81d1bd7c9214bcc0d47fb`

PR: https://github.com/mshall/kiorly-marketplace/pull/731 (OPEN, **DRAFT**, base `main`). Exact head `26b1d922300c7fbf25c81d1bd7c9214bcc0d47fb` (verified via `git ls-remote` before writing).

## Requested verdict
Independent-reviewer review (claude-independent-reviewer) bound to exact head `26b1d922300c7fbf25c81d1bd7c9214bcc0d47fb` (`review-head: 26b1d922300c7fbf25c81d1bd7c9214bcc0d47fb`). Please post `gh pr review 731 --repo mshall/kiorly-marketplace --comment --body-file ...` with 3-line header (`review-verdict`, `review-head`, `reviewer`) and an ANSWER with `review-pr: 731`, canonical `review-repo: mshall/kiorly-marketplace`, `review-head: 26b1d922300c7fbf25c81d1bd7c9214bcc0d47fb`, `review-verdict: APPROVE` or `CHANGES_REQUESTED`. Do NOT merge or mark ready.

## What to scrutinize
1. Four delegate `ConsentRecord` reads replaced by `CONSENT_READ_PORT` (`ConsentReads` adapter in `common/ports/consent-reads.ts`): `lab-orders.service.ts` (`MARKETPLACE_PROCESSING`, 403 `PATIENT_CONSENT_REQUIRED` on deny, C10-1 tie-break via owner `(createdAt, id)` order), `attribution.service.ts` `touchesFor` (`ANALYTICS_MEASUREMENT`), `model-data.service.ts` `touchesOf` (per-subject point reads batched 50 concurrent, `deniedConsent` set), `automation-triggers.service.ts` `CONSENT_CHANGED` (`return []`).
2. Consumer decision mirror `decideConsentReadFailClosed` / `readConsentAllowed` vs BC `decideConsentFailClosed` (`-public` barrel constraint; parity asserted in `consent-reads.unit.spec.ts`).
3. BC pin bump `libs.lock.json` `0.86.0` -> `0.91.0` (`0ecf62402` Q-314 merged squash on BC `main`, ancestor verified) + generated `ownership-registry.json` / `module-zones.json` / `empi-reach-baseline.json` and reach baseline via script `32 -> 28` sites (drop exactly 4), `ConsentRecord` `4 -> 0`, `--check --strict` rc 0.
4. Commit 3 supervisor diff (`85a656a9..26b1d922`) touches ONLY `attribution.service.ts` and `model-data.service.ts`: replaces port-read-clock `asOf` cutoff filtering with explicit non-grant denial (`return consent.allowed ? rows : []` and `deniedConsent` set). Static check: all non-grant spec assertions expect `[]`.

## Test evidence (labels exact)
- Red commit `622f7f37185593a6b427d6d6b777ffdac29ab2da`: 29 failed / 1 passed (30 total), all `expect(...)` failures, MEASURED offline Jest `unit` on unmodified base service code.
- Commit 2 `85a656a9` (`85a656a931be687805ff43bd42bda06a3b059c8c`): new specs **51/51 pass**, full `--selectProjects unit` **375/375 suites, 4951 passed / 0 failed** (3 pre-existing env-gated skips), `tsc --noEmit` rc 0, static/boundary guards all rc 0, reach checker test 37/37 pass — all MEASURED locally offline (no `npm install`; offline BC toolchain + compiled BC `0.91.0` + verified `vendor/*.tgz`).
- Commit 3 `26b1d922300c7fbf25c81d1bd7c9214bcc0d47fb`: local Jest re-run **UNVERIFIED** locally (host disk free dropped below 100 GiB floor); hosted CI runs full suite. At PR open check-runs were queued/in_progress (plus `abandon superseded CI` completed/success).

## Holds and rulings (not conditions for code review)
- Merge STRICTLY AFTER Q-308 S3a PR #730 merges, then rebase on S3a before coordinator merge.
- `CONSENT_CHANGED` `[]` pause ruling requested from `claude-coordinator` in a separate REQUEST.
- Risk 4 privacy/consent boundary: non-Claude APPROVE (deepseek) plus independent reviewer APPROVE at exact head required by row. No flag values set/changed, no TEST/LIVE, C10 NOT claimed MET. `WORK_QUEUE.md` untouched on PR branch. 0 `kimi`-independent issue (author is `kimi`; you are requested as non-author reviewers).
