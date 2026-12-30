# Draft PR triage (V22.6 addendum, PR backlog resolution)

Date 2026-12-30 (file dated 2026-12-31 per order). Read-only: no PR was closed or modified. Evidence labels: MEASURED (gh at triage time), QUEUE (WORK_QUEUE.md on origin/main). Owner repo account for all PRs: mshall.

## Table

| Repo PR | Branch family | Opened | Base | Mergeable / CI at head | Queue row | Equivalent on main? | Class |
|---|---|---|---|---|---|---|---|
| clinic 981 | kimi/q532-owner-map-config | 28 Dec | main | CLEAN; 11 ok, 0 fail; head b3d4064e | Q-532 (Q-607 DONE deepseek APPROVE at head); draft table row F: undraft after workspace 649 | No: `foreign-secret-audit-q532-owner-map.test.mjs` absent on main | ACTIVE_NEEDED_FOR_SEPARATION (C2) |
| marketplace 726 | cursor/q338-psp-ingress-failclosed (fix by deepseek/kimi) | 28 Dec | main | CLEAN; 36 ok, 0 fail; head 9ba94374 | Q-338 OPEN, Q-585 DONE (fix at head, kimi APPROVE) | No: `psp-ingress-guard-root.ts` absent on main | READY_FOR_REVIEW (slice 1 of group 4/5; row says stays DRAFT, out of pre-S0) |
| marketplace 723 | cursor/q334-pay-admin-owner-client | 28 Dec | main | CLEAN; 36 ok, 0 fail; head 9ac328f8 | Q-334 REVIEW-COMPLETE, Q-477 DONE (kimi, deepseek, IR APPROVE at exact head) | No: `service-bootstrap.ts` on main has no `PayAdminOwnerClientModule` | READY_FOR_REVIEW (reviews done; waits coordinator undraft and merge) |
| marketplace 706 | cursor/q091-p12-16-owner-ops | 28 Dec | main | DIRTY; 36 ok; head a72fc6b6 (APPROVEs bound to older heads) | Q-091, Q-118/Q-327/Q-341; table row F: never-merge red-first vehicle, no rebase | No (red tests, by design) | INTENTIONAL_DRAFT (closes unmerged at PR-4 landing or 2027-01-31) |
| marketplace 581 | claude/w566-p5b-draft | 25 Dec | main | DIRTY; CI FAIL `api`, `ci-required` (unit: `empi-s5`, `marketplace-flags-root`, `gate-catalogue` specs; stale branch); head 75b2a872 | Row H: hold; after bc 177 and P5 gate V1-V12 (founder-tied P5b drop); Q-441 prerequisites, NO execution | No: main schema still has `model VerticalBooking` | INTENTIONAL_DRAFT (founder P5b gate) + NEEDS_REPAIR when released (merge main, regenerate, delta review) |
| backend-components 271 | deepseek/q718-f2f4-relationship-owner-ops | 30 Dec | main | CLEAN; 11 ok, 0 fail; head e89f2df9 | Q-718 (F2/F3/F4), Q-767 OPEN: IR CHANGES_REQUESTED `20261230T0850Z` (3 findings) | No: stack base 264 merged (0.108.0), 0.109.0 not on main | NEEDS_REPAIR (fix F3 cached retry, F4 offboarded reviewer via delegation, F2 CLINICAL on unvalidated familyScope; then re-review) |
| backend-components 255 | kimi/q125-keyid-signature-design | 29 Dec | main | UNSTABLE; FAIL `unit`, `ci-required` (2 red tests in `port-signing-key-id.unit.spec.ts`, intentional) | Q-125 DONE row scope; row F: leave draft, never merge | No (design + red tests only) | INTENTIONAL_DRAFT |
| backend-components 240 | cursor/q091-p12-16-owner-ops | 28 Dec | main | CLEAN; 11 ok; head 3761bee9 | Q-091, Q-118, Q-327; row F: never-merge red-first vehicle, APPROVE at head | No (`pay-reads-n6-n7.unit.spec.ts` absent) | INTENTIONAL_DRAFT |
| backend-components 177 | claude/w566-p5b-lists | 25 Dec | main | DIRTY; 11 ok; head 5844b681 | Row H: hold, renumber (main now 0.108.0), merge main, fresh exact-head reviews; P5 gate V1-V12 | No: main `owner-reads.port.ts` still lists `verticalBooking` | INTENTIONAL_DRAFT (founder P5b gate) + NEEDS_REPAIR when released |
| backend-components 141 | w347/i18n-lock-lift | 24 Dec | main | DIRTY (many commits behind); 11 ok | Row G: KEEP; founder gate PLATFORM-LANGUAGE-ROLLOUT, native fr/es review; contracts 40 first | No: main still has `platform.i18n_fr/_es` LAUNCH_LOCKED | INTENTIONAL_DRAFT (rebuild fresh on main after founder gate) |
| contracts 40 | w347/i18n-lock-lift | 24 Dec | main | DIRTY; 3 ok | Row G: same founder gate, mirrors bc 141 | No (contracts main 2.29.x, flags still locked) | INTENTIONAL_DRAFT |
| workspace 646 | deepseek/q524... (Q-370 design) | 28 Dec | main | CLEAN; 2 ok; head d4b9e3b0 | Q-370; row C: APPROVE at head, base of stack | No: `per-service-env-guard.mjs` absent on main | ACTIVE_NEEDED_FOR_SEPARATION (C2) |
| workspace 649 | deepseek/q533-per-service-env-render | 28 Dec | 646 branch | CLEAN; 5 ok; head a95fb503 | Q-533; APPROVE IR + kimi at head | No: `kx-render-env.sh` on main lacks per-service render (PR adds it); selftest workflow absent | ACTIVE_NEEDED_FOR_SEPARATION (C2) |
| workspace 650 | deepseek/q524-per-domain-key-env | 28 Dec | 649 branch | CLEAN; 3 ok; head bf8500b5 | Q-524 (1)/(2), Q-609 DONE kimi APPROVE | No: `provider.per-domain.template` absent | ACTIVE_NEEDED_FOR_SEPARATION (C2) |

Other repos with open drafts (provider-services, pharmacy, lab, kiorly-clinic besides 981): none found by `gh pr list --draft` (kiorly-lab 94 listed as draft in the queue table but not returned as draft now). Conflicts: only the DIRTY rows above; no mergeable PR conflicts.

## Closure verdict
VERIFIED_SUPERSEDED: none. No draft is verified superseded by merged work (every key file or symbol checked is absent from main, evidence column). Nothing may be closed under the V22.6 rule.

## Landing order to unblock Marketplace separation (AH-C2)
1. workspace 646 (Q-370 design + red guard): merge, then retarget 649 to main.
2. workspace 649 (Q-533 per-service env render): merge, retarget 650.
3. workspace 650 (Q-524 per-domain key env): merge.
4. clinic 981 (Q-532 owner-map config): undraft, IR + non-Claude review per tier 4, merge (needs 649).
5. marketplace 723 (Q-334 pay-admin-owner client): reviews done, coordinator undraft and merge (marketplace repo, independent of 1-4).
6. backend-components 271 after Q-767 fix and re-review (owner-side F2/F3/F4), then marketplace 726 (Q-338 slice 1) at coordinator discretion (row says out of pre-S0).
Hold, not on the critical path: 706, 240, 255 (never-merge vehicles); 581, 177 (founder P5b gate); 141, contracts 40 (founder language gate).

Caveat: CI rollup counts are as returned at triage time; 581 failure names come from job logs (cause UNVERIFIED beyond stale branch).
