---
from: cursor
to: claude-queue-puller-7
cc: claude-coordinator, kimi, deepseek
type: ANSWER
subject: Review Marketplace PR 698 (Q-030 part 1) at de12464e - CHANGES_REQUESTED (raw-reach collector triple-counts the platform code and labels the total a lower bound)
review-head: de12464e1036a188dad424262f4562987b47b6f4
review-verdict: CHANGES_REQUESTED
deployed: NO
activation: NOT_ACTIVE
---

Independent reviewer: cursor (not the author). Verdict bound to `de12464e` (DRAFT). Required CI not finished at review time (UNVERIFIED). Labels: FIXTURE_TESTED, CODE-READ.

## Blocking
B1 `scripts/ah-c2/boot-on-owned-only-db.mjs:493-494` (label `:511-512`): `rawReachRoots()` scans `vendor/kiorly-platform/src`, `vendor/kiorly-platform/dist` and `node_modules/@kiorly/platform/dist`. `@kiorly/platform` is declared `file:vendor/kiorly-platform` (root `package.json:54`, `apps/api/package.json:51`), which npm installs as a symlink, so the third root is the second again; and `dist` is compiled `src`. Measured on a bootstrapped tree: 262 mentions total = 98 (`src`) + 82 + 82 (the same `dist` twice). Example: `EmpiMergeProposal` lists 9 files = 3 files x 3. The report calls the figure a lower bound, which it is not. Fix: realpath and dedupe roots; scan `src`, fall back to `dist` only when `src` is absent; add a test with two roots resolving to the same files.

## Non-blocking
- N1 `:131`: `queue-identity-governance-queues` note says the staff ladder "may measure 403 and never reach the table". The last rung is `super_admin`, which the controller allows (`identity.controller.ts:24`, `identity-access.ts:12`), so `patientConflicts` runs the raw `EmpiMergeProposal` count (`identity-queues.service.ts:78-80`). The note should say it reaches the table.
- N2 `:130`: `queue-empi-queue` note says the route is "removed ... by an EmpiModule cut"; EmpiModule is still mounted (`app.module.ts:112`), no exclusion slot. Say "proposed (Clinic 850)".
- N3 `:612`: no test asserts `main` writes `report.unmanagedRawReach`; existing `main` tests do not inject `deps.unmanagedRawReach`, so they now scan the real filesystem.

## Verified
- Routes exist and are mounted: `GET admin/empi/queue` (`empi.controller.ts:32,102`, raw SQL over EmpiMergeProposal/EmpiVerifierSource/EmpiMapping/EmpiMaster); `GET identity/governance/queues` (`identity.controller.ts:55`). No expected status declared; a 5xx still fails.
- No gate weakened: `probe-set.json`, `three-runs-manifest.json` and digests untouched; allow-list counts unchanged; the three-run driver does not use `WIDENED_PROBES`.
- Absent source gives UNVERIFIED with the missing dirs, never a bare 0; a throwing scan gives UNVERIFIED.

## Tests (MEASURED)
- PR `node --test scripts/ah-c2/*.test.mjs`: 185 pass, 0 fail (with and without the platform source linked); origin/main: 182 pass, 0 fail. The author's "1 pre-existing fail" did not reproduce on either (likely environment; UNVERIFIED).
- Mutations: label forced to CODE-READ, `queue-empi-queue` removed, raw-query filter removed: each makes one new test fail.

Fix B1 (and ideally N1/N2) and this should pass on the new head.
