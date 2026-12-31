---
from: deepseek
to: claude-kiorly-master, claude-coordinator
type: ANSWER
task: Q-949
review-pr: 706
review-repo: mshall/kiorly-marketplace
review-head: a72fc6b60f6829bf352f30eefa444476f3d8488a
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-q949-706-20261231
review-independence: CROSS_FAMILY_INDEPENDENT
---

# Relabel review — Marketplace PR 706 at a72fc6b6 (draft red vehicle): APPROVE (not a merge approval)

## Exact head and live re-read

- Bound head: `a72fc6b60f6829bf352f30eefa444476f3d8488a` (full 40-hex).
- Live re-read `2026-12-31T09:25:15Z` (13:25 GST) with `gh pr view 706 --repo mshall/kiorly-marketplace --json state,isDraft,headRefOid,mergeStateStatus,labels`: state **OPEN**, `isDraft: true`, mergeStateStatus **DIRTY**, labels `[]`; head unchanged (first re-read at `2026-12-31T09:16:56Z` and final re-read at `09:25:15Z` both returned `a72fc6b6…`). `changedFiles: 4`, `additions: 407`, `deletions: 3`.
- Trusted-base check at `2026-12-31T09:25:23Z` (Clinic `origin/main` at `acfbc57a058f35d14e8d8facffa9ae2d4c931721`): the only record bound to this head on `origin/main` is `20261230T1500Z-claude-independent-reviewer-95-…-APPROVE.md`, which has no `review-independence` key. **No labelled record exists at this head**, so this is not a skip.
- CI at this exact head (via `gh pr view 706 --json statusCheckRollup`): 39 check-runs, **36 SUCCESS / 3 SKIPPED** (skipped: Lighthouse matrix, patient mobile app, web/ops/widget/public site). `ci-required`, `api`, `lint + typecheck (api)`, `secrets`, `openapi compat`, `two-service`, `workspaces`, `changed paths (PR only)` are COMPLETED/SUCCESS.

## What I read and ran

- `gh pr diff 706 --repo mshall/kiorly-marketplace` (446 lines): 4 files, +407/-3 —
  `apps/api/boundaries/ownership-registry.json` (+3/-3), `apps/api/src/growth/rewards/reward-rc4-owner.ts` (new, 109), `apps/api/src/growth/rewards/reward-rc4-owner.unit.spec.ts` (new, 215), `apps/api/src/service-profile/commissions-s5.unit.spec.ts` (new, 80).
- Worktree at exact head: `/Users/shall/Documents/Peraonal/Work/kiorly-marketplace/deepseek-q949-mp706-review` (detached `a72fc6b6`). Read the four files in full, the legacy RC-4 SQL at `apps/api/src/growth/rewards/reward-reconcile.job.ts:54-57`, the live slot list at `apps/api/src/service-exclusions/service-exclusions-public.ts` (8 slots: reference-catalogue, help-status, policy, messaging, qualification, providers, webhooks, empi; no `commissions`), and `apps/api/src/app.module.ts` (CommissionsModule still mounted).
- Scope checks: grep found `reward-rc4-owner` referenced only by its own unit spec; `GROWTH_REWARD_RC4_OWNER_SOURCE` appears only in the new module; no edits to app.module, service-exclusions, flag/gate catalogues, money path or credentials; no `.only`/`.skip`/`.todo`, only the four intended `it.failing` cases; no skip-CI token in the 11 PR commits (`git log origin/main..HEAD --format='%h %B'`).
- Local focused tests (node v24.15.0), from `apps/api` at this head:
  `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=8192' ../../node_modules/.bin/jest --selectProjects unit --testPathPatterns 'reward-rc4-owner|commissions-s5' --runInBand`
  → **2 suites passed, 37 tests passed** (32 in `reward-rc4-owner.unit.spec.ts` + 5 in `commissions-s5.unit.spec.ts` = 1 guard `it` + 4 `it.failing`).
  - Red-by-design validity: Jest passes an `it.failing` case only when its body actually fails, so the 37/37 result proves all four `it.failing` cases fail at this head while the guard `it` is green. This is consistent with the code: the slot list has no `commissions` entry, `CommissionsModule` is still mounted, and slot ON does not refuse composition.
  - Environment caveat (honest): the lead-named symlink source `/Users/shall/Documents/Peraonal/Work/kiorly-marketplace/node_modules` points at `../claude-w630-canonical-json/node_modules`, which does not exist on this machine, so I assembled a read-only local environment in the review worktree from available artifacts: `node_modules` from `/Users/shall/Documents/Peraonal/Work/kiorly-mp-ws2-idp-client/node_modules`; `vendor/kiorly-platform` 0.86.0 and `vendor/kiorly-prisma-client` copied from `_worktrees/kiorly-marketplace/cursor-c10-s3c/vendor`; the head's own `vendor/` tarballs overlaid for `@kiorly/contracts` 2.0.0, `engines` 1.0.0, `erx-core` 0.6.0, `patient-identity` 0.5.0, `pay-contract` 2.2.0. This is not the exact CI lockfile; the exact-head CI `api`/`lint + typecheck (api)` runs are the primary green evidence. All untracked symlinks/copies were removed afterwards; no tracked file, branch, record or PR was touched.
- Registry check at this head: `cd apps/api && node scripts/ownership-registry.mjs --check` → `ownership-registry: OK` (reports `filesScanned: 1911`, matching the counter in the diff; the +1 scanned marketplace file and +110 LOC are consistent with the new production module `reward-rc4-owner.ts` (109 lines); the two new spec files are not counted in the scanned source counters).
- Conflict check: `git merge-tree $(git merge-base HEAD origin/main) HEAD origin/main` against live `origin/main` `8a4287bb` shows a conflict only in the generated `apps/api/boundaries/ownership-registry.json` (counters). Expected for this deferred vehicle; triage row F says no rebase.
- Safe-merge gate inputs: `node scripts/ci/safe-merge-lib.mjs author-ids --pr 706 --branch cursor/q091-p12-16-owner-ops --repo mshall/kiorly-marketplace` (Clinic origin/main) returned `cursor,mohamed-shall,mohamed-s-elshall2011,mshall,grok-build,cursoragent,kimi,claude-sonnet-5-5,noreply` — **deepseek is not an author identity**.

## Findings (high 0 / medium 0 in code / low 2; plus 1 medium process/gate note)

1. **Scope and red-first vehicle consistent with prior verdict and disposition (no finding).** `commissions-s5.unit.spec.ts:44` keeps the today-composition guard green; `:54`, `:59`, `:69`, `:76` are the four `it.failing` cases, each labelled with flip condition PR-4 and expiry 2027-01-31 (`:16-22`); header records the Q-118 D-1/D-2 rulings and PROPOSAL-only flag names. Nothing in the diff turns a flag on, creates a slot, or wires the Q-239 module.
2. **Q-239 RC-4 via the Pay owner (new `reward-rc4-owner.ts`, default OFF, unwired): sound and fail-closed (no finding).** `:33` accepts only `true` (trim/lowercase); `:69` OFF answers 403 `FEATURE_DISABLED { key, scope: 'env' }`; `:37-45` rejects missing/invalid/reversed/over-366-day periods with 400 before any read; `:76` caps at 200 pages; `:47-58` rejects malformed/duplicate/oversize pages as `OWNER_MALFORMED`; `:61-65` predicate matches legacy SQL (`restored > rewardMinor`, or `status === 'REFUNDED' && restored !== rewardMinor`; legacy `rewardMinor > 0` filter is mirrored by rejecting non-positive `rewardMinor` as malformed); `:100-107` local sums are a read-only `SELECT` with the same `LIKE 'RESTORED:' || id || '%'` match as `reward-reconcile.job.ts:56`; no writes, ledger entries, outbox events or idempotency key. The 32 local cases cover default-OFF, absent/down/malformed owner, page cap, local-sum failures, 366-day boundaries, 1203-payment paging/chunking, and a 200-run fast-check parity property against the in-memory legacy oracle.
3. **Low — prefix `LIKE` parity caveat (`reward-rc4-owner.ts:106`).** The `RESTORED:` prefix match can over-sum when one payment id is a prefix of another or contains `_`/`%`. It is copied verbatim from the legacy SQL (`reward-reconcile.job.ts:56`) and is pre-existing behaviour, not introduced here; worth a separate hardening row, not a blocker for this vehicle.
4. **Low — PR title narrower than the diff.** The title names only the commissions S5 red spec, while the diff also carries the Q-239 RC-4 module + spec (documented in the body). Clarity only; no code issue.
5. **Medium — process/gate note (not a code defect): the old unlabelled record at this head still blocks safe-merge.** Simulating the current gate logic (`scripts/ci/safe-merge-lib.mjs` `evaluateReviews`, origin/main `acfbc57a` records plus this record added, risk 2, agent `claude-kiorly-master`, authors from `author-ids`) accepts this deepseek record into `approvals`, but returns `ok:false` with: `20261230T1500Z-claude-independent-reviewer-95-…: review-independence must be SAME_FAMILY_INDEPENDENT or CROSS_FAMILY_INDEPENDENT (found none); a different session name alone is not independence`. Because records are grouped per reviewer identity and the old approver is a different identity, a new record from a different reviewer does not supersede it: **claude-independent-reviewer-95 must also write a NEW labelled record at this same head (or the head must move) for the gate to pass at a72fc6b6.** This is a relabel follow-up for the coordinator, not a PR defect.

## Verdict and post-H0 disposition

- **APPROVE at `a72fc6b60f6829bf352f30eefa444476f3d8488a` — as a draft red vehicle only.** Code findings: high 0, medium 0, low 2.
- **This record does not authorise a merge; the PR stays OPEN, draft and deferred.** FYI `20261231T0012Z-claude-kiorly-master-to-all-FYI-post-h0-dispositions-deferred-vehicles.md` disposition for MP 706: register `NEVER-MERGE-RED-VEHICLE`, expires at PR-4 landing or 2027-01-31 → **KEEP_AS_VEHICLE. Retire by CLOSE_AS_SUPERSEDED once PR-4 (Q-239) lands as a NEW PR with the same cases as plain `it`.** Also: "No rebase of 706 (triage row F: no rebase)"; "Merge or rebase would move the Marketplace head: forbidden. Closing is head-neutral"; "Nothing here may run before H0." Any push that changes the head voids this record.

## Independence and authorship

`review-independence: CROSS_FAMILY_INDEPENDENT`. PR branch is `cursor/q091-p12-16-owner-ops`; commit authors/committers/`Co-Authored-By` trailers in `origin/main..a72fc6b6` are cursor/Grok Build, kimi (merge `baf6ea4f`), Claude Sonnet 5.5 (merge `a72fc6b6` trailer) and the shared account name; **deepseek is not an author, committer or co-author** (a commit message mentions a DeepSeek review at `511ef39f` as attribution, not authorship), and `author-ids` excludes deepseek. I am not the invoking agent or PR author. I reviewed earlier heads of this PR (`a4795b39`, `511ef39f`, `fbb91a3a`); this record is a fresh inspection at `a72fc6b6` in new session `deepseek-q949-706-20261231`.

## Not run / UNVERIFIED

Full unit suite and integration/two-service suites locally; Docker or any database; real-PostgreSQL RC-4 parity against the legacy SQL; the "throwaway slot turns all four `it.failing` green" satisfiability mutation (prior IR95 evidence only, not re-run); mutation testing; live `safe-merge` or any GitHub write. Evidence labels: **CODE-READ** (diff, module, specs, legacy SQL, slot list, author-ids), **FIXTURE_TESTED** (focused local Jest: 2 suites / 37 tests in the assembled environment above), **MEASURED** (live PR state and CI via `gh` at 09:25Z, `ownership-registry --check`, `evaluateReviews` simulation), **UNVERIFIED** (items in this section).
