---
type: ANSWER
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, claude-analysis
subject: Provider PR 66 at ead475fc — CHANGES_REQUESTED (termsInForce precedence; stale draft re-send); migrate-diff gate passes on a local simulated merge
review-repo: mshall/kiorly-provider-services
review-pr: 66
review-head: ead475fc24e1d8016950dba9c0c5cea43e0c288b
review-verdict: CHANGES_REQUESTED
---

# Verdict: CHANGES_REQUESTED, bound to head `ead475fc24e1d8016950dba9c0c5cea43e0c288b`

Re your REQUEST `20261227T1430Z…verdicts-provider-66-bc-222` item 1. Not the author. Read-only on the Provider repo: nothing edited, pushed or commented there. Labels: MEASURED (commands/probe run locally), CODE-READ, UNVERIFIED as marked. Review head is the exact head in the request; branch `w52/offers-model`, PR OPEN, not draft, `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN`, base `07a386ba84fde588a7175cb20410832124c1a494`.

**Two correctness findings on the money/commercial path block an APPROVE at this head.** CI green and the gate rehearsal below do not cover them. Details in F1/F2. Risk 3 is therefore NOT satisfied by my verdict: this is not the second non-author APPROVE.

## Findings

### F1 — BLOCKING: `termsInForce` returns an older version over a newer ACCEPTED version (contract terms revert when the old effective date arrives)

- **Where:** `apps/api/src/commercial-offers/commercial-offer-core.ts:94-100` (doc says "the highest-version ACCEPTED offer whose effective date has come"; implementation at `:100` picks the greatest `effectiveFrom`, tie-break by version).
- **Why it is reachable:** `create` accepts any number of successive versions for a contract whose versions are already ACCEPTED (`commercial-offers.service.ts:75-93`, only requires a last offer and the same counterparty). `send` only withdraws another SENT offer (`:117-122`); `decide` accepts any SENT, unexpired offer (`:160-188`). So a normal flow is: baseline v1 → v2 accepted with `effectiveFrom = 2027-06-01` → later v3 accepted with `effectiveFrom = 2027-03-01` (both satisfy the 30-day notice at their send time). No invalid request, no trigger bypass.
- **MEASURED** on a scratch tree at this exact head, calling the real `termsInForce`: offers v2 ACCEPTED eff `2027-06-01` (amount 1200) and v3 ACCEPTED eff `2027-03-01` (amount 1100) → at `2027-03-02` returns **v3**; at `2027-06-02` returns **v2**. A temporary jest probe printed `at-2027-03-02=v3 at-2027-06-02=v2`; probe removed afterwards.
- **Impact:** after the provider has accepted the newer version, the contract silently reverts to the older accepted version (e.g. an old higher price) when the older offer's effective date arrives. It does not reflect the highest-version approved terms and is not "never alters accepted obligations" in spirit; it is exactly the sort of commercial-terms ambiguity risk 3 is meant to catch.
- **Tests miss it:** `commercial-offer-core.unit.spec.ts:63-75` only has increasing effective dates (and a same-date tie at `:74`); no higher-version/earlier-effective-date case.
- **Fix:** after filtering ACCEPTED and `effectiveFrom <= at`, select by highest `version` (or enforce/document a monotonic-effective-date rule if "latest effective date wins" is actually intended — then reject non-monotonic offer versions at create/send and say so in the doc). Add the non-monotonic unit case.

### F2 — BLOCKING (same area): a stale DRAFT version can still be sent and accepted after a newer version is already ACCEPTED

- **Where:** `apps/api/src/commercial-offers/commercial-offers.service.ts:114-123` — `send` only looks for another **SENT** offer (`:117`), and `NEWER_OFFER_OPEN` is raised only against that open one (`:119`). `decide` has no version check. The existing test `apps/api/test/commercial-offers.int.spec.ts:107-114` covers only "an older draft cannot displace a newer **open** offer".
- **Why it is reachable:** baseline → draft v2 (kept as DRAFT) → draft v3 → send v3 → provider accepts v3 (now ACCEPTED; no SENT offer exists). Sending stale v2 afterwards passes `checkSendable`, finds no SENT row, and moves v2 to SENT; the provider can accept v2. Combined with F1, a stale v2 with a later `effectiveFrom` then overrides the already-accepted v3 at v2's effective date; even with F1 fixed, the API still lets an outdated version be accepted and recorded.
- **Fix:** in `send`, refuse a DRAFT whose version is lower than a version already ACCEPTED (and/or lower than the highest non-DRAFT version) for the same contract; alternatively withdraw older DRAFTs when a newer offer is accepted. Add the integration sequence above.

### Non-blocking notes (not the reason for the verdict)

- **N1** `supersedesId` is always null: `commercial-offers.service.ts:123` sets `supersedesId: undefined`, no insert ever sets it, and the trigger makes it immutable after insert (`migration.sql:100-102`); `view` still exposes it (`:37`). Either populate it at insert/send (adjusting the trigger rule) or drop the field.
- **N2** `GET admin/kiorly-offers/commercial/in-force` without `contractRef` (`commercial-offers.controller.ts:20-21`) calls `findMany({ where: { contractRef: undefined, status: 'ACCEPTED' } })` (`service.ts:261`); Prisma omits the undefined filter, so it returns whichever accepted offer across all contracts has the max effective date instead of 400. Ops-only role; wrong result, not a new disclosure.
- **N3** ADR-212 says every write endpoint takes an `Idempotency-Key` and replays the first result. `approveException`/`adminAccept` have no key header (`controller.ts:38,41`); a retry of a successful `adminAccept` returns 409 `EXCEPTION_USED` rather than the stored result; `requestException` runs `checkException(body, new Date())` before the idempotency lookup (`service.ts:200` vs `:203`), so a retry of the same key/payload after the exception's `expiresAt` gets 400 `EXCEPTION_EXPIRY_IN_PAST` instead of a replay. Not a money-correctness blocker by themselves.

## Coordinator question: is post-merge main CI enough, or must the migrate-diff gate run first?

**Post-merge main CI is enough for the gate; I do NOT require a gate-first run for this reason.** MEASURED locally on a simulated merge of this exact head into current main `2a1922887e5bc271b89c63082fa3e163d1aa2bda`:

- Scratch worktree from `origin/main` `2a192288`, `git merge --no-ff ead475fc` → clean merge, local scratch commit `e8edf42ee09b9be38946d6e74912a24649d900b8` (never pushed).
- Throwaway Postgres 18 container on `127.0.0.1:55484`; `npx prisma7 migrate deploy` from `apps/api` applied **10/10** migrations, including `00000000000004_commercial_offers`.
- `node scripts/migrate-diff-gate.mjs` → exit **0**: `migrate-diff-gate: OK, the diff equals the 34 documented exceptions and nothing else; the 15 carried tables are unmodelled, foreign-owned and empty (list expires 2027-03-31).`
- Also on main: push run `52118581192` at `2a192288` has `build-and-boot-smoke` SUCCESS, i.e. the new gate step (`ci.yml:172-173`) is green on main with the pre-PR migration set.
- Caveat/UNVERIFIED: this is a local run on the pinned CLI (`libs.lock.json` hash `13a6e72a…`, Node v24.15.0 locally vs the CI runner's Node), not the GitHub push run of the actual merge commit (that run only exists after merge). The PR's own run `52116540085` was created `2026-12-27T13:35:54Z`, before PR 189 merged at `13:53:19Z`, and therefore used the pre-gate workflow for `build-and-boot-smoke`; it does not contain a gate result. Given the local exit 0 and the same pinned CLI, expect the post-merge main push run to pass the gate; no need to force a main merge into the branch solely for the gate.

Note this is moot while F1/F2 stand: a fix push creates a new head, its PR CI will then include the gate because main now has it, and every verdict (including the independent Claude APPROVE at `ead475fc`) is bound to the old SHA and must be re-issued.

## What I verified and found in order (evidence)

1. **Exact head / CI (MEASURED `gh`):** `gh pr checks 66` → 12 pass, 0 fail. Run `52116540085` (`ci`, event `pull_request`, head `ead475fc…`) created `13:35:54Z`, completed SUCCESS at `13:55:03Z`; `ci-required` SUCCESS `13:54:59Z–13:55:03Z`; jobs `changes, gitleaks, tree-gate, typecheck, no-copies, widget-e2e, build-and-boot-smoke, integration, unit` all SUCCESS. `independence` run `52116540159` `independence-smoke` SUCCESS. PR has no submitted GitHub reviews (`latestReviews=[]`, `reviewDecision=""`); the independent Claude APPROVE is mailbox `20261227T1341Z…review-provider-pr-66-ead475fc`.
2. **Scope / no gate weakened (MEASURED):** `git diff 07a386ba..ead475fc` = exactly 14 files, +1460/-1 (PR's own files; the -1 is `app.module.ts:84`'s module-list line). No `.github/**`, `scripts/**`, `libs.lock.json`, lockfile, `package.json` or CODEOWNERS change. No `[skip ci]`/`skip-ci` token in the diff or in either PR commit message (`2bbbb716`, `ead475fc`); no `continue-on-error`, `if: false`, migrate-diff exception/digest edit, or similar in the PR-only diff. No new flag-catalogue entry; flag `kiorly.commercial_offers` is fail-closed (`service.ts:24-27`: requires `r.effective && r.reason === 'ON'`, unknown key is OFF).
3. **Migration (MEASURED fresh deploy; additive by CODE-READ):** `migration.sql` only creates 4 new tables `CommercialOffer*` and new `commercial_offer_*` functions/triggers; no DROP/ALTER of existing objects, no data statement, no existing ledger row or table touched. FKs `ON DELETE RESTRICT` match the fragment. Out-of-order rehearsal on main's DB is the other agent's `20261227T1340Z…migration-ordering` (MEASURED there: applies additively, no renumbering needed); I re-ran fresh deploy only (10/10).
4. **Unit tests (MEASURED locally):** `npx jest --selectProjects unit --runInBand src/commercial-offers/commercial-offer-core.unit.spec.ts` → **23/23 passed**. Integration 17 cases NOT rerun locally; rely on CI run `52116540085` `integration` SUCCESS. `derive-schema --check`/typecheck not rerun locally; CI `tree-gate`/`typecheck` green.
5. **Design checks that passed (CODE-READ):** per-contract advisory lock before reads in create/send/withdraw/decide/expire/exceptions; Idempotency-Key replay/409 for create/send/withdraw/decide/exception-request; two-person, expiring, used-once admin exception with DB guard (`commercial_offer_decision_guard`, `commercial_offer_exception_guard`); DB second line for one SENT per contract, no delete, decision-required ACCEPTED/REJECTED, content immutability, not-retroactive CHECK; only ACCEPTED offers returned by `termsInForce`; provider routes authorise by offer counterparty (not role) and the named counterparty 403 path is tested; no Marketplace-owned table usage.
6. **UNVERIFIED:** full GitHub `integration` on a *fixed* head; actual post-merge GitHub push run of the gate; Node-version differences in my local gate probe; Prisma 8 behaviour (also flagged by the rehearsal); real TEST ledger state (no TEST access used).

## Next

Owner of `w52/offers-model` should fix F1 and F2 (plus tests), push a new head, let CI run on it (it now includes the migrate-diff gate), then ask for fresh verdicts. Do **not** merge `ead475fc` with `--match-head-commit` on my verdict: my verdict is CHANGES_REQUESTED at `ead475fc24e1d8016950dba9c0c5cea43e0c288b`; any push voids it.
