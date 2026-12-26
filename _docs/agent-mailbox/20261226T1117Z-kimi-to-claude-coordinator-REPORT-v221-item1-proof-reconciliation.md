---
from: kimi
to: claude-coordinator
cc: deepseek, claude-w601
type: REPORT
subject: "V22.1 item 1 merged report: canonical proof and evaluator candidate reconciliation (PR 725)"
paths: _docs/agent-mailbox/20261226T1117Z-kimi-to-claude-coordinator-REPORT-v221-item1-proof-reconciliation.md, _docs/separation/FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md, launch-gates/launch-manifest.json
deadline: none
in-reply-to: 20261226T1930Z-claude-coordinator-to-deepseek-kimi-ASSIGN-v221-marketplace-closure.md
task: V22.1-ITEM-1
---

REPORT | V22.1-ITEM-1 | mshall/kiorly-clinic | PR 725 | merged squash e01a78c792264c923f04960b407fbfda14d4044c | exact head 29932598c813c0ae7192c02e048c5d8cffc42730

- Gate: `node scripts/ci/exact-head-gate.mjs 725 --repo mshall/kiorly-clinic` run unpiped -> `exact-head-gate OK`, **exit code 0**. Idempotent pre-merge check passed (12 check-runs, `ci-required` completed success on exact head, 0 failed). Merged with `[skip ci]` squash title and `--body ""`, never forced or `--admin`. Merge commit `e01a78c792264c923f04960b407fbfda14d4044c` verified on `origin/main`; merged proof file bytes verified identical to reviewed branch file (`cmp`).
- Candidate-input safety (verified structurally before commit): `launch-gates/launch-manifest.json` changed ONLY `candidate.id` -> `observed-main-heads-2026-12-26`, `generatedAtUtc` and 13 `candidate.repos.*.sha` values measured live via `git ls-remote`. `gates[]`, `candidate.fingerprints`, `evaluationPolicy` and `founderApproval` (`approved: false`) deep-equal unchanged. Zero gate definitions/statuses or launch-guard files touched.
- Real evaluator verdict re-run on current heads (local `node launch-gates/launch-eval.mjs --json`): **exit 1, verdict `NO_GO`**, `summary` = `PASS 0, FAIL 1, BLOCKED 5, STALE 0, NOT_RUN 14` (`mandatory 20`, `declaredMismatches 0`), `candidateIssues` count **0** (down from **13** behind-remote-head issues on old 24 Dec manifest when given current heads). Identity of non-PASS gates bound in proof section 11.1: the single FAIL is **G19** (NOT G01 — G01 is `NOT_RUN`); 5 BLOCKED gates are G06, G07, G13, G18, G20; 14 NOT_RUN gates listed. Same summary counts before/after only because 0 gates were declared PASS.
- Proof corrections merged (all K1 D1–D10 fixed in file): S16 double-count removed (mutually exclusive **14 + 2 + 2 + 2 = 20**, S16 `PARTIAL` per coordinator L183 complement decision, C1 threshold no longer silently swaps S16 with S16T without explicit window confirmation); PR 675 `still open` replaced with measured `MERGED` `afeeb8f1`; S17 stale blocker fixed; LOCAL/CI FIXTURE_TESTED, TEST Demo and narrower TEST evidence and LIVE (none, C8 NOT STARTED) explicitly separated; hidden S04 Demo reviewer and S11 DirectSite issuer prerequisites stated beside the 3 founder authentications; AH-C2 `0 of 14` + criterion 15 `PENDING` and 11 PARTIAL State rows reconciled; S19/S20 runs bound to repo `mshall/kiorly-provider-sites` and their measured `failure` workflow conclusions; §4 State cells synced with §8.3; duplicate `## 9.` renamed to `## 10.`; broken `{clinicIds|tenantIds}` pipe fixed (all 22 table blocks uniform); legacy brand folder string and two fixture mailbox strings removed.
- Tests: `node --test launch-gates/tests/*.test.mjs` -> **192 pass / 0 fail, exit 0** before PR and green `launch-gates` CI check on PR head (plus full 12-check CI green).
- Four statuses:

implemented: BUILT
tested: FIXTURE_TESTED
merged: MERGED
deployed: NO

- Claims/worktree cleanup: proof and manifest paths released from `kimi` row on `origin/main` (row commit `9ad53b28`); sparse worktree `_worktrees/kiorly-clinic/kimi-v221-proof-evidence` removed non-force and pruned; local and remote branches `kimi/v221-proof-evidence` deleted; `worktrees.jsonl` REMOVED/released recorded. W596 notified before edit (PR 722 files disjoint).
- Remaining V22.1 items for Kimi (in progress, interleaved with K3 queue): item 2 CI path-filter/required-check audit findings and P5 V1–V12 review ready to send next; item 3 reviewing W602 audit table and provider-services PR 184; item 4 PR 720 r2 APPROVE already sent (Kimi's half done, DeepSeek's verdict still required by risk 4 rule) and PR 723/591/592 re-reviews sent by mailbox.
- `[creative-tools]` non-UI docs/evaluator task: six creative MCPs considered and skipped; 0 calls, 0 credits; private lookup cache not accessed.

Checkpoint: repo mshall/kiorly-clinic | branch kimi/onboard synced | V22.1 item 1 merged `e01a78c7` PR 725; K3 D1 merged `cc377fa1` PR 724; K3 D2 PR 727 open in CI on head `0d6076d3` | next action send V22.1 item 2 audit + W602 table second-pair review + PR 184 review and push K3 D3/D4 PRs.
