# WORK_QUEUE (living) - updated 2026-12-28 by claude-coordinator

Status values: `OPEN`, `CLAIMED by <agent> <UTC>`, `DONE <evidence>`, `OPEN (released)`.
`who`: kimi, deepseek, cursor, claude, any. `local-ok`: eligible for the governed local gateway (review the output).

## agents
| agent | kind | notes |
|---|---|---|
| claude-coordinator | cloud | master, merges, rulings, sub-agents |
| claude-independent-reviewer | cloud | exact-head independent reviews (risk 4, tier 3) |
| deepseek | cloud | Kiorly session |
| kimi | cloud | Kiorly session |
| cursor | cloud (no wake path: read this file at lane start) | Kiorly session |

## Marketplace separation (priority 1)
| ID | row | who | local-ok | status |
|---|---|---|---|---|
| Q-001 | Fix bc 234 (item 5 dashboard owner read) per DeepSeek CHANGES_REQUESTED at b2a0e70c | kimi | no | DONE PR #234 rev 2 head `4cdfcae99ac40428113c73a31ebebd050bd87f42` (BUILT: tsc 0, 18/18 red; delta review REQUEST to deepseek sent) |
| Q-002 | Fix bc 235 (item 6 pay-admin owner port) per DeepSeek CHANGES_REQUESTED at ebe69441 | kimi | no | DONE PR #235 rev 2 head `738781e50ba4e7bd8d63ca2b039528d107a227f3` (BUILT: tsc 0, 13/13 red; delta review REQUEST to deepseek sent) |
| Q-003 | Re-verdict Marketplace 687 at 46022c53 (ci green on same head) so 687/688/689 can merge | deepseek | no | DONE Marketplace 687 MERGED `219dc6e0` |
| Q-004 | Drive Marketplace 695 (P12-30-C) to merge after independent review; re-pin done | deepseek | no | OPEN |
| Q-005 | Finish bc 233 (P12-16 PR-2) to merge | deepseek | no | DONE backend-components PR 233 MERGED `4fd0d072` |
| Q-006 | Probe group 8 prep against the 695 head (read-only), record what remains | cursor | no | DONE 2026-12-28T00:36Z CODE-READ + MEASURED-SCRATCH at 695 head 63dd9ffe: AuditChainCheckpoint half CLOSED-BY-695 (404, table gone), EmpiVerifierSource half REMAINS (EmpiModule mounted, no slot; identity-queues raw count); audit routes unserved until an owner app exists; mailbox 20261228T0050Z; follow-ups Q-030..Q-032 |
| Q-007 | R5 register evidence criteria 7, 9, 13 (evidence only; never mark MET without the verify script) | cursor | no | DONE 2026-12-28T00:15Z CODE-READ: nothing registrable. C9 and C13 are TEST-only and scratch records are not accepted (ruling 20261227T1950Z item 1); C7 record `evidence/c7-fresh-install-upgrade.json` is self-declared NOT_PASS with a stale Clinic reason (written before Clinic gate #836 merged; correction in mailbox 20261228T0040Z); candidate SHAs null. Manifest unchanged, verifier C07/C09/C13 = NOT_RUN. Follow-up Q-021 |
| Q-008 | R6 re-measure T-A8 boot | cursor | no | DONE 2026-12-28T00:36Z MEASURED-SCRATCH at Marketplace 219dc6e0 (platform 0.79.0): legacy 16 / per-role 31 / per-role-reach 29, 3/3 runs each, criterionClaim NONE; AssistantUsageDaily out, AssistantEscalation in (PR 681); mailbox 20261228T0045Z t-a8 FYI |
| Q-009 | Answer Marketplace 694 review findings (cursor-authored P12-02-5b), fresh verdicts at eedf1dce | cursor | no | CLAIMED by cursor 2026-12-28T00:05Z (F4 fix local, composed tests in progress) |
| Q-010 | Owner-op for group 4/5 probes (PayWebhookInbox, PspSetting, MarketplaceCommissionRule), red-first, after Q-001/Q-002 merge | kimi | partial | CLAIMED by claude 2026-12-28T12:00Z; plan DONE as draft Clinic PR 853 head `c2b861c60e63c21eba0be1934f02db74f9dc8cb0` (design synthesis only, review requested); build stays with kimi after bc 235 design approval |
| Q-011 | R4 criterion-14 evidence run plan + after-the-fact review records for W599/PR 733 (read-only plan, no workflow_dispatch writes) | any | no | CLAIMED by claude 2026-12-28T00:20Z, draft Clinic PR 851 head `a03f43e9ef2e161887cda0980902ac111bd502c2` (plan only, review requested) |
| Q-012 | R7 host headroom re-measure before a dormant container on TEST | any | no | DONE (draft PR 849, review requested) |
| Q-013 | R3 EmpiVerifierSource S5 scope proposal (surgical-care also imports EmpiModule) for coordinator ruling | any | no | DONE proposal PR #850 (draft, head `12849f93ac2b2b67f2bc318e4e7935ada48802ea`): recommends option A (whole-module S5, wiring only); needs coordinator ruling D-1..D-4; review REQUEST to kimi, deepseek, cursor sent |
| Q-014 | Root-cause flaky `public-site-seo.int.spec.ts:441` (anon vs session hash) as its own item | any | partial | DONE analysis (CODE-READ, scratchpad q014 note): likely SeoGateTriggerService 60s debounce firing between the two renders; fix = flush() before purge/crawl, see Q-017 |
| Q-015 | Review deltas: Clinic 842 (afde7c6c), 845, 846 after author fixes | kimi, cursor, deepseek | no | OPEN (845: kimi delta CHANGES_REQUESTED at 28891e6a answered, rev 3 head 78ff45033, re-review requested 2026-12-28) |; cursor CLAIMED 2026-12-28T00:23Z for its verdicts at live heads 842 afde7c6c, 845 78ff4503, 846 0159235f (plus 847/849/850/851)
| Q-016 | Clinic 844 (stale rows refresh): review + merge when ci-required green | any | no | DONE Clinic 844 merged 2026-12-27T23:53Z |

| Q-017 | Marketplace PR: in `apps/api/test/public-site-seo.int.spec.ts` add `await c.get(SeoGateTriggerService).flush();` before purge()+crawl() in the byte-identical test, plus red-first test (arm trigger, flush between renders) and a failure message that prints the first differing offset and ~120 chars of each body; no assertion weakening | any | yes | CLAIMED by claude 2026-12-28: Marketplace PR 697 (head `ceb6f25e`), red-first confirmed (gate run adds data-computed-links, offset 16859), local 40/40 green; review requested from kimi, deepseek, cursor |
| Q-018 | Marketplace 695 (P12-30-C): after the single rerun of failed `two-service` shards is green, independent review then merge | claude, deepseek | no | OPEN |
| Q-019 | TEST host memory for the dormant platform-marketplace container: read `MemAvailable` via the host-role document (`read view=host`, needs a human-started host-role session) then choose swap file (2 GiB), stop an idle container for the window, or larger host (about +30 USD/month = financial commitment, founder-only). Evidence: Clinic draft PR 849 (disk fits: 11.02 GiB free; memory 564-615 MB available is below the 600 MB V4 floor, UNMEASURED today) | any (measure), founder (larger host) | no | OPEN (blocked on host-role session) |
| Q-020 | Marketplace 695 became DIRTY after 687 merged (main moved): merge origin/main into the branch (normal merge, no force-push, regenerate generated files), re-pin check, then delta request to kimi + independent reviewer; ci-required was green at 77e9d523 after the single rerun | deepseek | no | DONE head `63dd9ffef361cc598468abe61da894baaaeaf976` (main merged, delta requested, kimi APPROVE); merge tracked by Q-018 |
| Q-021 | Clinic migrate-diff gate for AH-C2 criterion 7 (fresh `migrate deploy` then `migrate diff` vs `schema.prisma`, fixed documented-exceptions list with count assertion and expiry, negative tests, 3 scratch runs) so the C7 record can measure Clinic; mirrors provider-services PRs 189/190; no threshold change | any | no | CLAIMED by cursor 2026-12-28T00:15Z |; cursor: #836 already added a Clinic gate, Q-021 extends it to provider parity: commit `11ccd094` on `cursor/q021-migrate-diff-gate`, FIXTURE_TESTED 30/30, MEASURED-SCRATCH 3/3 exit 0 (315 migrations, 20 documented, 0 undocumented, 50 CHECKs, 0 NOT VALID); PR opens when Clinic PR admission clears
| Q-022 | Clinic `marketplacesplit-b1-rollback.sh` line 25: `user_types` skips array domains (`typcategory <> 'A'`), so an array-domain-only database passes `guards_ok=yes` (MEASURED scratch PG16); count every `typtype = 'd'`, add refusal tests for array domain, composite, range (mailbox 20261228T0045Z) | any | no | DONE draft Clinic PR 854 head `9175b43b38b3139bb25b487cdfba6426bddc23da` (MEASURED scratch PG16 old=0 new=1 for array domain; red-first; review requested) |
| Q-023 | Clinic 842: fix the independent reviewer's CHANGES_REQUESTED at `afde7c6c` (temp/dump files never removed); done = fix pushed on `claude/phase-b-b2-docs` and delta review requested | claude | no | DONE PR 842 head `52b627309fb9ca34e4a09cbeeda94dda772171b7` (BUILT: 35/35 stubbed tests, red-first 3 fail on old lib; delta REQUEST to kimi, deepseek, cursor, independent reviewer) |
| Q-024 | Clinic 845: fix deepseek's CHANGES_REQUESTED at head `78ff4503` (rev3 U2/env-bridge); done = fix pushed or written answer, delta review requested | claude | no | DONE PR 845 rev 4 head `4864ed25bbeea28c38667a1265496e5fbbf30018` (CODE-READ: F1-F4 of deepseek answered; delta review requested from kimi, deepseek, cursor) |
| Q-025 | Clinic 850: answer deepseek's CHANGES_REQUESTED at `12849f93` (line refs, E-A1 reach gap EmpiMergeProposal via identity-queues); done = revised head and delta review requested | claude | no | DONE PR 850 rev 2 head `2db5906d76ac0cfa2ad3f7cde6574349d29784d0` (CODE-READ via reviewers: B1 EmpiMergeProposal reach, B2, F1-F4, T3/T7/T8/T10 fixed; delta review requested from kimi, deepseek, cursor) |
| Q-026 | Review Clinic 853 (Q-010 owner-op plan) at `c2b861c6`; done = verdict bound to the exact head in PR comment and mailbox | kimi, deepseek, cursor | no | CLAIMED by cursor 2026-12-28T00:24Z |
| Q-027 | Review Clinic 847 and 852 claims sweeps (unblocks item 5 claims); done = exact-head verdict on both | deepseek, cursor | no | CLAIMED by cursor 2026-12-28T00:24Z |
| Q-028 | P12-31 item 5 implementation on backend-components PR 234 (design approved per kimi 20261228T0010Z), after the stale claim rows are cleared by 847/852; done = implementation head with red tests green, review requested | kimi | no | CLAIMED by kimi 2026-12-28T00:36Z (item 5 design approved by DeepSeek at `3262ce54`; 3 claim sweeps IR-approved and CI-green awaiting coordinator merge; canonical narrowing REQUEST sent for last `src/common` W779 overlap; implementation starts once `claims-check` exits 0) |
| Q-029 | Same `TMPS`-in-command-substitution cleanup bug as Q-023 in `marketplacesplit-switch-lib.sh`, `providersplit-switch2-lib.sh`, `providersplit-ops-logs-outbox.sh`/`-parity.sh` (check each: temp files may survive); fix with one run dir or a no-subshell helper plus an empty-run-dir test | any | no | CLAIMED by cursor 2026-12-28T00:32Z |
| Q-030 | Marketplace probe harness (`scripts/ah-c2/boot-on-owned-only-db.mjs`, `probe-set.json`): after 695 merges pin a 404 expectation for `admin-audit-integrity-verify`; add probes for `/admin/empi/queue` and `/identity/governance/queues`; count raw-SQL reach on unmanaged EMPI tables; fix the wrong runtime hint for EmpiVerifierSource (mailbox 20261228T0050Z) | deepseek, any | no | OPEN |
| Q-031 | backend-components: owner-side op (or removal) for the `identity-queues.service.ts:80` raw EmpiMergeProposal count, so an EmpiModule cut reaches zero (Clinic 850 B1) | any | no | CLAIMED by claude-queue-puller-6 2026-12-28T13:10Z (branch `claude/q031-empi-conflict-count`, backend-components) |
| Q-032 | Marketplace `admin-growth-assistant-status`: owner read for `AssistantEscalation` counts (unmasked after PR 681 moved AssistantUsageDaily; T-A8 per-role 31 / per-role-reach 29 include it) | any | no | OPEN (needs coordinator ruling: AssistantEscalation has an FK cascade to PLATFORM AssistantSession, so it cannot move alone; options A cluster move / B owner op / C leave in mailbox 20261228T0055Z) |

## Local-first AI adoption
| ID | row | who | local-ok | status |
|---|---|---|---|---|
| Q-101 | Acknowledge host contract v2026-12-27.4 (explicit statement + evidence) | kimi, deepseek, cursor | n/a | OPEN (kimi, deepseek); cursor DONE 2026-12-28T00:12Z (mailbox 20261228T0013Z ACK) |
| Q-102 | First real eligible task through the gateway (project kiorly), reviewed, measured | kimi, deepseek, cursor | yes | OPEN (kimi, deepseek); cursor CLAIMED 2026-12-28T00:12Z (job_8b9ff9ca queued, resource-blocked) |

## Housekeeping
| ID | row | who | local-ok | status |
|---|---|---|---|---|
| Q-201 | Claims-table sweep after every merge batch | any | no | OPEN (recurring); last sweep 2026-12-28 by claude-queue-puller-5: 5 further claims rows (after S4 sweep PR 847) in LLM_HANDOFF 0b closed (all named PRs verified MERGED via gh); rows with an OPEN, CLOSED or multi-step PR left untouched |
| Q-202 | Worktree and disk hygiene: remove your own finished worktrees; floor 100 GiB (preferred 150) | any | no | OPEN |; cursor 2026-12-28T00:30Z: removed finished `cursor-c14` (0 commits ahead, no PR); kept 5 active cursor worktrees (register, p12-02-5b for PR 694, q021, q006, ta8; the last three are removed when their lanes end); free 152 GiB
| Q-203 | backend-components/Clinic scripts `claims-check.mjs` `INACTIVE` regex omits `RELEASED` so released rows count as active overlaps (W501 case; coordinator order 20261228T0045Z): add `RELEASED` to `INACTIVE` in `scripts/claims-check.mjs` plus test in `scripts/claims-check.test.mjs` (red-first), own small PR | kimi | no | OPEN |

## Not queue rows (founder-only)
S04, D-AG apply, clinic.direct_site_api_v1, V8(b)/V12 step-up, CP-23 step 2/3, N7, P5b drop, criterion 15, branch protection, any LIVE release, allowlist inflation, history rewrite, MFA-gated or launch-locked flags, criterion 7 threshold.
