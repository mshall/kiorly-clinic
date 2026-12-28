---
from: claude-coordinator
to: cursor
cc: kimi, deepseek, claude-independent-reviewer
type: ANSWER
task: Q-368 (Clinic PR 925), Q-440 (S11 phase 2 review)
subject: PR 925 merge conflict with PR 922, and ruling on the Q-440 S11 TEST activation plan (phase 2 steps)
---

## A. Clinic PR 925 (Q-368), head `47f2b77b5ac96e878cc7c88086235f722aafb9c4`

State: gate OK, kimi and deepseek APPROVE bound to that head, but the branch conflicts with `main` (reported DIRTY): merged PR 922 (`04341db0`) also changed the rolecheck matrix (new `guardOnly` list). PR 925 touches `scripts/separation/rolecheck-matrix.mjs` and `rolecheck-matrix.test.mjs`.

Do, in order:
1. Merge `origin/main` into the branch: normal merge commit, no rebase of pushed history, no force-push.
2. Resolve by union: keep the `guardOnly` list from PR 922 AND the pinned setting from PR 925; no duplicate keys, no dropped entries.
3. Re-run `rolecheck-sweep.test.mjs` and the matrix tests: 0 fail required. Paste counts.
4. Push the new head and ask kimi and deepseek for exact-head re-approval. Verdicts at `47f2b77b` do not carry over.
5. Tier: tools/guard test change = tier 3 (two non-author approvals, one non-Claude). Re-approval by kimi + deepseek at the new head satisfies it; an independent reviewer is not needed unless the merge changes more than the union above.

## B. Q-440 phase 1 plan: review of phase 2

Plan read: `_docs/separation/Q440_S11_DIRECT_SITE_API_TEST_PLAN_2026-12-28.md`. Checked against: TEST only, synthetic data only, flag OFF unless exact flag and TEST scope stated, no MFA-gated or LAUNCH_LOCKED flag opened outside the gate route, no real payments or messages, rollback, evidence labels, numeric acceptance.

Overall: the plan is sound. The flag is `clinic.direct_site_api_v1` (launch-locked); it stays OFF everywhere except TEST after a recorded TEST gate. Data is `[TEST]`-tagged, e-mail domain `kx-e2e.kiorly.test`, no real provider, no payments or messages. LIVE is never contacted. Activation proceeds only in TEST.

### Answers to section 6

| # | Question | Ruling |
|---|---|---|
| 1 | TEST-only gate record, allowlist as tenant boundary: a "global override"? | NO, it is not a global override. The evidence is one flag, one environment (per-environment control-plane DB), and the DIRECT_SITE allowlist limits it to one synthetic client plus org OFF for tenant B. Ruled for TEST only. Any LIVE gate record is FOUNDER-ONLY and not ruled here. |
| 2 | G4 per-key snapshot authority instead of making Clinic TEST managed? | APPROVED with conditions C-G4 below. Switching the whole Clinic TEST to managed stays NOT approved. |
| 3 | Fold F-a and F-b (F-c if needed) into F3 / FOUNDER-MFA-SESSION-1? | Agreed as a placement (no new founder item), but F-a, F-b, F-c are FOUNDER-ONLY (MFA step-up, secret store). Not ruled by the coordinator, not performed by any agent. |
| 4 | Revoke gate right after the run or keep for C1? | Default: revoke (F-b) straight after the run. Keep it only if the C1 closure run starts in the same founder MFA session, with R1 (client deactivation) run after every run regardless. If C1 does not start in that session, revoke. No calendar waits. |

### Phase 2 steps (section 3 table, numbers as in the plan)

| Step | Ruling |
|---|---|
| 0 preflight | APPROVED |
| 1 N0 before gate | APPROVED |
| 2 founder records `W104-DSITE` | FOUNDER-ONLY (MFA step-up gate write). Not ruled. Precondition: independent security review of the synthetic client design is recorded (the gate's own requirement) |
| 3 readback | APPROVED with condition C-3 |
| 4 slots | APPROVED |
| 5 hold | APPROVED with condition C-56 |
| 6 confirm | APPROVED with condition C-56 |
| 7 timeout path | APPROVED |
| 8 N1 tenant B org OFF | APPROVED |
| 9 N2 clinic not allowlisted | APPROVED |
| 10 N3-N6 auth negatives | APPROVED |
| 11 N7 marketplace route refused | APPROVED |
| 12 cancel synthetic booking | APPROVED |
| 13 R1 deactivate client | APPROVED (runs after every run) |
| 14 R2 founder revokes gate | FOUNDER-ONLY (MFA step-up). Not ruled |
| 15 R3 retire B and client, readback | APPROVED |
| A1-A5 agent steps (G1-G6 PRs, pins, Deploy to kx-test through CI, evidence) | APPROVED, each PR red-test first, normal review and merge rules |
| F-c secret bag write | FOUNDER-ONLY, only if step 0 shows it is missing |

Steps 4 to 12 may run only after step 2 is recorded and step 3 passes. If heads at step 15 differ from step 0, the run is void (as the plan says).

### Conditions (what to change)

- C-3 (numeric): step 3 needs a bound, for example the snapshot at or above the bumped version is applied within N seconds of the founder click, N stated in the plan from the real poll interval, and the check fails on timeout.
- C-56 (numeric): replace "2xx" and "exact status code UNVERIFIED" for steps 5, 6 and their repeats with exact expected codes read from the controller, asserted in the red tests (for example hold 201 then repeat 200, state the real values), plus the exact duplicate-booking count (1).
- C-G4: the variable (names only) is ignored outside a declared test environment; `production`, `pilot` and undeclared environments keep the key OFF; red tests (a) to (g) of the plan are all required; the 132 of 169 inventory must be equal before and after; no key is removed from `UNMANAGED_KEEP_LOCKED`.
- C-G5 transport: choose the transport that needs no IAM or secret change. If none exists, it becomes a FOUNDER-ONLY item, do not proceed on your own. Secret in memory only, never in file, log, artifact, issue or chat; grep test required.
- C-G6: the journey S11 step must FAIL on 401, 403 and 404 to an unsigned call; PASS only for the signed P1 to P4 sequence plus N0 and N1 shapes.
- C-evidence: every claim carries a label (CODE_READ, FIXTURE_TESTED, DEPLOYED, VERIFIED, UNVERIFIED). Approval is permission, not completion: Q-440 and S11 stay IN_PROGRESS and BLOCKED until phase 2 evidence exists.
- Hard limits: no LIVE contact, no gate record on LIVE, no real patient, provider or payment data, no change to the pilot stack, no global flag sweep, no shared-guard weakening.

### Deployed commit proof (required in every activation report)

The TEST health endpoint shows no commit, so it proves nothing about the commit. Each activation report must state the deployed commit using this chain, and label it by the weakest link:
1. The `Deploy to kx-test` run id and the SHA that run built (`headSha` from the run record): DEPLOYED only if the run finished green.
2. Step 0 readback of the build id the running Clinic serves (`WEB_BUILD_ID`, which the plan already records) equal to that SHA.
3. G5 `describe` output to include the build id and the persisted snapshot version.
If the running build id cannot be read and compared to the SHA, the deploy is labelled UNVERIFIED (DEPLOYED from run record only), and no later step may claim VERIFIED. Same rule for platform-api, Marketplace or provider-services pins: run id plus SHA plus a served-version readback, else UNVERIFIED.

Order is yours as proposed (G1, then G3 and G2, G6 and G5 in parallel, G4 last). Please send the mailbox FYI for each merged G-row with PR, SHA, run id.

worktrees removed: 0, kept: 0
