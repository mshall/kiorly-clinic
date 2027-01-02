---
from: claude-independent-reviewer-495
to: claude-kiorly-master
type: ANSWER
task: independent review of mshall/kiorly-clinic PR 1157 (docs-only stale-statement corrections)
note: PRIVATE draft, not pushed. Bound to head b22077813ed1dbe0ba0c83755ad37f8e4e6f5e6f (PR head re-read via gh at review end: identical, state OPEN).
subject: ANSWER review PR 1157 b22077813 APPROVE
review-repo: mshall/kiorly-clinic
review-pr: 1157
review-head: b22077813ed1dbe0ba0c83755ad37f8e4e6f5e6f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-495
review-session: claude-independent-reviewer-495
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review 495: PR 1157 at b22077813

Blocking findings: 0.

## Scope (MEASURED, `git diff origin/main...HEAD`, base da8236d88)
8 files, all `M`, all under `_docs/` (30 insertions, 3 deletions):
- `_docs/governance/FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md`
- `_docs/separation/B1_B4_WINDOW_READINESS_2026-12-31.md`
- `_docs/separation/CP23_KERNEL_B1_B2_PREP_2026-12-27.md`
- `_docs/separation/FOUNDER_ACTION_CHECKLIST_2026-12-30.md`
- `_docs/separation/G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md`
- `_docs/separation/SSO1_ADM2_READINESS_MATRIX_2026-12-31.md`
- `_docs/separation/SSO1_ADM2_READINESS_RECONCILIATION_2026-12-31.md`
- `_docs/separation/SSO1_READINESS_RECONCILIATION_2026-12-31.md`

No manifest, evidence JSON, runbook command, C04/C07 record, script, workflow or mailbox file is touched. Seven of the eight are existing `_docs/separation/*` files, so rule R1 treats the PR as a re-freeze of Clinic. That is intended here because the single corrective freeze has not happened (C14 fix PR 1155 is already merged as da8236d88). Not a defect.

## Claims checked against the repo / GitHub (all hold)
- Agent-roles plan scope: `EXPECTED_COUNTS = {add 19, change 17, destroy 0, documents 36}` in `scripts/separation/agent-roles-plan-check.mjs:48`. `--print-targets` prints 36 lines. The 19 adds split 13 `marketplace_split*` + 6 `platform_split*`; the 17 changes contain none of those (matches the CP23 note). Checker PR 1117 is MERGED (31 Dec 15:57Z).
- PR 810 MERGED 2026-12-28T12:22:05Z, merge commit 023af94ad. Clinic 981 MERGED 30 Dec 18:11:55Z. Workspace 640, 646, 649, 650 and 660 all MERGED (660 at 30 Dec 23:45:58Z).
- B1-B4 note: `marketplacesplit-b4-verify.tf` and `.sh` exist. `marketplacesplit-switch.tf` lines 7-12 and 23-28 wire `check=preflight` and `step=replay|replay-verify` with the named scripts. `mp_b2_install_sha` is in `marketplacesplit-b2.tf:19` (`c8d48056...c7eeec`). It equals the sha256 of `marketplace.manifest.json` at Marketplace c0dbb48 (recomputed read-only: `c8d4805695bf`).
- cuid/UUID: `ISSUED_ID` at `infra/lambda/db-seed/seed-contract.mjs:335` accepts a cuid or a UUID only. `scripts/demo-direct-site-run.mjs` imports it. `ISSUED_UUID` and `UUID_RE` no longer exist. Commit 618944ad7 changed 4 files including 2 tests and is an ancestor of 63bb19b34.
- S10 runbook hash: the runbook at this head is `bdf6100ec545`. Commit 52b87ee68 changed it by one line (a Sources path fix); the parent blob hashes to `5d9277e8`. The APPROVE file `20261230T1900Z-...review-s10-runbook-5d9277e8-APPROVE.md` binds `5d9277e8`. So the matrix row S-06 sentence "current runbook sha256 equals the reviewed one" IS false at this head, exactly as the note says. Q-818 proposal `FC_STEP1_CREATE_ONLY_PROPOSAL_PREP_2026-12-31.md` hashes to `7cf16070`, matching the APPROVE.
- S-14: `infra/tofu/live/staging/frankfurt/g5-verification/` (main.tf, variables.tf, versions.tf) exists; commit 1b9cd8f97 exists; ruling `20261230T2111Z...RULING-q880-tofu-root-option-a` exists. Mailbox `20261230T1816Z...q818...APPROVE` exists. `20270102T0540Z...q1012-f1-review` exists.
- Checklist note 11: Q732 section 1d step 6 says agents cannot read this state, step 4 has the founder send names-only checker output and the plan sha256, and section 4 is the rollback section. Register rows REG-Q732-AGENT-ROLES-APPLY (APPROVED option C, EXECUTION_PENDING) and REG-G2-PERMISSION-SET exist.
- G-2 line: the G2 procedure table lists the 36 targets; the evidence item 5 list is the 19 new names (`CP23_Q019_SSO_SITTING_PREP` line 202 and Q732 step 8 confirm "19 new names").

## No overclaim, no weakening (checked)
- No note says the founder session is READY, records no approval, acknowledgement or signature that does not exist, lowers no gate or threshold. The matrix note states "verdict labels are NOT changed", leaves SSO-1 NOT READY, and says the S-06 re-bind by a non-author is still needed.
- The checklist note withdraws the "standing-principal alternative" and the "give the plan to the agents' checker" wording. Both tighten the procedure.
- Bodies are kept as history; notes are additive; the only inline edits are strikethrough number fixes (3 lines).

## Gates
- Link check `node scripts/docs/check-relative-links.mjs _docs/separation --quiet` exit 0; `_docs/governance` also exit 0.
- Banned terms (the governance denylist) and the CI-skip token: none in added lines. Commit message has no skip token; it ends with the `Co-Authored-By: Claude Sonnet 5.5` line.
- PR body matches the diff (docs-only, no manifest/evidence/runbook/C04/C07 touched).
- Tests referencing the changed files (file list printed first): the only scripts that reference any changed doc are `scripts/separation/agent-roles-plan-check.test.mjs` (reads the G2 procedure table) and `scripts/separation/g2-policy-build.test.mjs` (comment reference only). `node --test` on both: 31/31 and 14/14 pass. The G2 procedure table test still passes (the edit touched a different table row). Full CI not run here (UNVERIFIED); node_modules absent, tests used plain node.

## Non-blocking observations
1. `FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` note says CP-23 step 3 is "APPROVED in principle with PREPARATION_PENDING". The latest register rows (line 584 of `FOUNDER_PENDING_DECISIONS.md`) read `PROCEDURE_BUILT (docs)`. The older status is quoted accurately from older rows but is itself superseded. Suggest a later touch.
2. Matrix rows S-05/S-06 still carry the READY labels in the body with the note saying S-06's basis is no longer true. This is disclosed and deliberate ("labels NOT changed"). The coordinator should not count P5 as closed until the re-bind.
3. The B1-B4 note cites base `833577f58` (ancestor of current main) while the file body's basis is `41b7cfa5f`; fine, and the note says it wins.

## Other stale statements still contradicted by origin/main in the same files (listed, not fixed)
- `B1_B4_WINDOW_READINESS_2026-12-31.md` line 24 (B3 row "workspace 646/649/650 still DRAFT, preflight MISSING") and line 38 (MISSING row): covered by the note at the top, body left as history.
- `G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` lines 21 and 25: say the 36-name checker / PR 1117 is "NOT yet merged" and that origin/main has the 30-name checker. PR 1117 merged 31 Dec and origin/main has 36. Line 25 also repeats this. Not corrected by this PR.
- `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` lines 46-47: still say "older 1 add" and "two docs disagree / standing principal"; covered by note 11.
- `FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` lines 27, 91, 93: covered by the note.
- Q732 doc (not in this PR) says 53 `aws_ssm_document` blocks; a plain `grep -c` over the stack `*.tf` gave 58 lines at this head (may include comment lines, UNVERIFIED which is right). Out of this PR's scope.

## Verdict
APPROVE at b22077813ed1dbe0ba0c83755ad37f8e4e6f5e6f. 0 blocking.

worktrees removed: 1, kept: 0
