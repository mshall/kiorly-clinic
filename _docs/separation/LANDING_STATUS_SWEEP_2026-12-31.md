# Landing status sweep (2026-12-30 09:34Z, for the 31 Dec landing)

Author: `claude`. Docs only, read-only sweep. Labels: MEASURED (`gh pr view` at 2026-12-30T09:34Z, Clinic `origin/main` `6d73dd6aa`), CODE-READ (mailbox records on `origin/main`, matched by repo + PR + full head). No merge, no push to any PR, no flag, no deploy. Sources: `LANDING_ORDER_2026-12-31.md`, `Q383_REFREEZE_RUNBOOK_2026-12-31.md`.

## Table

"Appr@head" = distinct non-author APPROVE records bound to the exact current head (claude-independent-reviewer counts as one; the second must be non-Claude at risk 4). Risk from the review records (4 where a record says so; otherwise queue row).

| PR | State / draft / base | Full head | ci-required at head | Appr@head / needed | Merge-ready | Single next action (owner) |
|---|---|---|---|---|---|---|
| ws 646 | OPEN, ready, `main`, CLEAN | `a0eaaff1558264d6c305084233493790a6f01b53` | SUCCESS | 1 (kimi `0926Z`) / 2, risk 4 | NO | Request IR re-review at the new head (old IR APPROVE is at `d4b9e3b0`) (coordinator -> claude-independent-reviewer) |
| ws 649 | OPEN, ready, base `deepseek/q370-per-service-env` | `f596d27d0e2fb0ce3e1fbd7d0bc2a0867955ffa6` | SUCCESS | 1 (kimi `0926Z`) / 2, risk 4 | NO | IR re-review at the new head; merge only after 646, then retarget to `main` (re-bind) (coordinator) |
| ws 650 | OPEN, DRAFT, base `deepseek/q533-per-service-env-render`, DIRTY | `2f9f9d3ee79d752d34f82c659d6e8a42e7e5e9cd` | none (no `ci-required`) | 1 (IR `0930Z`) / 2, risk 4 | NO | Author (deepseek) rebases after 649 lands, undrafts, gets CI; then kimi re-review (deepseek -> kimi) |
| clinic 981 | OPEN, DRAFT, `main`, CLEAN | `b3d4064ebf9683cabbc0d996516b3a7d951b416f` | SUCCESS | 2 (deepseek `2252Z`, IR `0950Z`) / 2, risk 4 | NO (draft; needs 649/650 first; Q-776) | After 650: coordinator undrafts; any merge of origin/main voids both records (author deepseek -> re-review) |
| clinic 995 | OPEN, ready, `main`, state UNKNOWN | `46038b5a435d24ca3a2f793f2905b41a8de92c0e` | SUCCESS | 2 (kimi `1811Z`, IR `30 Dec 0700Z`) / 2 | NO (title "HELD for H0/R10") | Coordinator decides: land before `H0` (P6) or defer in writing; recheck mergeability (coordinator) |
| clinic 999 | OPEN, ready, `main`, UNKNOWN | `ee5b6c8f3d3937045c04d8bc1f46dab477627334` | SUCCESS | 0 / 2 (only a REQUEST at this head; IR APPROVE and kimi CHANGES_REQUESTED sit at `022379c4`) | NO | Review of the live head (kimi + IR) (deepseek requested `0914Z`) |
| clinic 1000 | OPEN, ready, base `deepseek/q332-delegate`, CLEAN | `0048d44f1be7d55c9098182ff16f7a47b29cca35` | none (0 checks, stacked base) | 0 / 2 (kimi APPROVE is at old `8edd1dfc`) | NO | Land 999 first, retarget to `main`, run CI, then review (deepseek) |
| mp 726 | OPEN, DRAFT, `main`, UNKNOWN | `9ba9437478e4d13b684eefc2c2ce120006f3bd93` | SUCCESS | 2 (kimi `2034Z`, IR `30 Dec 1000Z`) / 2, risk 4 | NO (draft; out of pre-S0 per queue) | Coordinator discretion, may defer; Q-768/Q-769 before pay REMOTE (coordinator) |
| mp 748 | OPEN, DRAFT, `main`, UNSTABLE | `529ca4d6aeab4dc8400ea41466995f9336d5e49f` | none | 0 / 2 (no record) | NO | Author fixes UNSTABLE, undrafts, then requests review (deepseek) |
| bc 271 | OPEN, DRAFT, `main`, CLEAN | `b6e9870670fe9ec9bb4226bb5f135093e0f25cb2` | SUCCESS | 3 (kimi `0911Z`, IR `1330Z`, IR-specialist `0928Z`) / 2, risk 4 | NO (draft; clinical-safety, security and privacy specialist reviews still required per landing order) | Coordinator confirms the specialist reviews exist, undrafts, `safe-merge` (coordinator) |
| mp 723 | MERGED | `9ac328f8385ae077b5b251fac1f87924438cff9b` | SUCCESS | n/a | merged | none (not in the sweep list; landing order row 5) |
| ps 203 | MERGED | `3dcab7c84058633d78a09197b2c5239aedb3cda5` | one FAILURE and one SUCCESS check both named `ci-required` (merged anyway) | n/a | merged | none |

## Heads that moved since the landing order

- 646: `d4b9e3b0` -> `a0eaaff1`. 649: `a95fb503` -> `f596d27d`. 650: `bf8500b5` -> `2f9f9d3e`. Every old IR record (and the `0843Z` kimi records) is void for the live head. Only kimi has re-approved 646 and 649 (`0926Z`), and IR only 650 (`0930Z`).
- 650 sits DIRTY on a stacked base and will change head again at the retarget after 649; same for 649 after 646, and 981 after 650.

## What blocks the Q-383 re-freeze (H0)

Runbook preconditions P1 to P4 need ws 646, 649, 650 and clinic 981 all MERGED with `ci-required` green on the merge head, and P6 needs 995, 999, 1000 merged or deferred in writing. Blocking, in critical-path order:

1. ws 646: needs the second reviewer (IR) at `a0eaaff1`, then merge.
2. ws 649: depends on 646; retarget + new head + two reviews.
3. ws 650: draft, DIRTY, no `ci-required`, base is the 649 branch; rebase + undraft + CI + kimi re-review after 649.
4. clinic 981: draft, depends on 650 (or 649 per order); records are bound to `b3d4064e` and any rebase voids them (Q-776).
5. clinic 995, 999, 1000: not P1 to P4 but P6: land before `H0` or defer in writing. 999 has 0 approvals at head; 1000 is stacked with no CI.

Not blocking H0: mp 726 and 748 (draft, out of pre-S0), bc 271 (needs only Marketplace/BC heads to be stable between F1 and F11; merging it first is the coordinator's choice), mp 723 and ps 203 (merged). Any merge in marketplace, provider-services or backend-components after F1 forces a redo from F1.

## Is the old freeze record expiry 2026-12-31T22:30:11Z at risk?

Expiry is not the danger: the runbook (section 6) says the old record `c4-non-owned-accounted-20261228.json` counts for nothing today (candidate SHAs null, `H0` `df8ea3e5` not a docs-only ancestor), so letting it expire loses nothing. The real risk is schedule: four sequential merges, each with a retarget or rebase that creates a new head and needs two fresh reviews, plus the P6 decisions, plus F1 to F11 inside the new record's 72 h window. As of 09:34Z on 30 Dec about 37 h remain to the old expiry and none of P1 to P4 is merged, so the re-freeze is likely to slip past 22:30Z on 31 Dec unless 646 lands first thing and the reviews are batched. A slip is harmless for the old record but delays C4; nothing here marks any criterion MET.

## Non-claims

No criterion is MET. `mergeStateStatus` UNKNOWN for 995, 999 and 726 is GitHub's lazy value and was not re-polled. Review matching used exact repo + PR + 40-hex head; a record without an explicit `review-head` was not counted. No private SHA, secret or PHI is included.
