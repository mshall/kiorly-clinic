# Coordinator ruling DRAFT: Clinic PR 921 (Q-410) section 9, C5 precondition R8 script-side guard

Date: 28 Dec 2026. Status: **DRAFT, not binding until the coordinator posts it.** Bound to PR head `5e6c6491a3700cfe4eeccab609355bb6eab09622` (read live, open, not draft). Rulings are additive and may be revised if the head changes. Docs only; nothing was run against TEST, LIVE, AWS or any database.

Criterion: SEPARATION-CRITERION C5 (zero authoritative copies). Queue row unblocked: **Q-410 script-row implementation** (the design and checker part is already BUILT and FIXTURE_TESTED in the PR). No criterion is claimed MET.

Evidence labels: CODE-READ (PR design note and diff at the head; origin/main `d4c65342c`; `_docs/separation/C5_WINDOW_RUNBOOK_2026-12-28.md`; `_docs/separation/CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` rows C5 and C1; coordinator ANSWER `20261228T1340Z` section 4b), REVIEWED (independent reviewer APPROVE at this exact head, 18 of 18 checker tests re-run by the reviewer), UNVERIFIED (the script row itself: not built, not run).

## Fixed rules these rulings rest on

| Rule | Source |
|---|---|
| P5a (closure-plan window 5) runs before B3; if the order ever changes, a reviewed prerequisite PR and a new coordinator ruling come first | ANSWER 1340Z section 4b |
| `quarantine_rows == 9663` stays exact; no restating | same, R3 |
| No gate weakened; a stricter check is allowed, a looser one is not | AGENTS.md conflict rule |
| One authoritative owner per record; P5b drop and `VerticalBooking` owner stay founder-tied | 4c, closure sequence C5 row |
| `mode=reverse` is always open (never blocked by topology rows) | `providersplit-p5a.sh` line 126, runbook section 5 |
| Additive, reversible change; TEST only; never touch live pilot data | AGENTS.md, global policy |

## Q1. Row semantics (PR section 3)

**Question:** approve `marketplace_on_target_database` as: PASS only when the derived database equals the typed `confirmTarget` and a read-only session check agrees; FAIL `unknown want=<C>` on any empty, error or session mismatch; INFO (not PASS, not counted) on `confirmTarget=none`?

**Safe options:** (a) approve as proposed; (b) approve and add a bounded timeout on the session query; (c) drop the session query (derived name only).

**Recommended ruling: (b). APPROVED with one condition.** The row is fail-closed on every unknown, reuses the existing `NF` refusal path (no new refusal code), and only tightens: today the row is always PASS (line 107 compares `market_db` with `DBM`, which is assigned from it). Option (c) leaves a case where the database is unreachable and the row still reads PASS, so it is refused. Condition (from the independent review, non-blocking there, binding here): the session query must run under a hard timeout and a timeout or non-zero exit reads as `FAIL unknown want=<C>`; the implementation PR shows this with a fixture test (stubbed hang). `INFO` on `none` stays: plan and verify only (line 5), never a writing mode.

**Unblocks:** Q-410 script-row implementation (design half).

## Q2. Option A or B for `confirmTarget` (PR section 6)

**Question:** keep `allowedPattern ^(platform|none)$` (A) or widen to `platform|kiorly_marketplace|none` (B)? Consequence: under A the Q-322 post-B3 write path (Clinic PR 914) is refused.

**Safe options:** A (smallest, stricter); B (only with a ruling that P5a runs after B3); A now with B reserved for a later ruling.

**Recommended ruling: Option A. APPROVED. Option B is NOT ruled and stays closed** until a separate coordinator ruling changes the window order. Reasoning: ruling 4b already says P5a runs before B3 and that a post-B3 run needs a reviewed prerequisite PR plus a new ruling; Option A makes the script enforce exactly that, so it adds no new policy. It is stricter than today, not weaker, and the PR 914 behaviour it reverses is the unreviewed side effect (an `apply confirmTarget=platform` that would rename inside `kiorly_marketplace`). Two binding clarifications:
1. Only the writing modes (`apply`, `seed`, `unseed`) are refused by the row. `reverse` and `verify` keep the line 126 rule (row informational, `NF` reset): the way back is never closed by this change.
2. Operational consequence recorded in the runbook text: window 5 runs `apply`, `verify`, `reverse` back to back before B3 (as 4b and the F1 order already require). `reverse` after B3 would run against the derived database, not the one where apply ran, so a reverse is never deferred across B3.
The scratch test `p5a-quarantine.test.mjs` line 98 case ("seed and apply succeed on `kiorly_marketplace`") flips to "REFUSED, both databases unchanged"; that flip is part of the implementation PR and is expected, not a regression.

**Unblocks:** Q-410 implementation scope (no `allowedPattern` change; `providersplit-p5a.tf` changes only the sha pin and the parameter description).

## Q3. Who implements, which reviewers (PR section 9 item 3)

**Question:** who changes the script, and which reviews (risk 3, SSM document text and sha pin change)?

**Safe options:** the PR author (cursor) implements; or another agent implements and cursor reviews.

**Recommended ruling: cursor implements** (author of the design and checker, holds the context), as a **normal code PR** from its own worktree: claim `providersplit-p5a.sh`, `providersplit-p5a.tf` and its tests in the claims table first; own PR head carries no skip token (CI runs; admission gate unchanged). Reviews: risk 3 per the V22 governance, exact-head verdicts from non-author reviewers, at least one non-Claude (kimi and deepseek by mailbox) plus the independent reviewer; the author of Q-322 (deepseek) is a suitable reviewer because the same lines were last touched there. The sha256 pin change is reviewed as part of the diff (old pin, new pin, one-line reason). Mutation runner covers every branch of the new row (swap `$C` for `$DBM`, drop `unknown`, PASS on `none`, ignore `seen`, no timeout). **Deploying the changed document to TEST (tofu apply) is a separate coordinator-granted window** (one deploy at a time, TEST only, never LIVE); merging the PR does not deploy it and agents do not self-grant the window.

**Unblocks:** Q-410 implementation assignment. Not founder-only: engineering change on TEST infrastructure inside approved architecture; no financial, MFA-gated, production or irreversible element.

## Q4. Checker in R8 now, before the script change (PR section 9 item 4)

**Question:** must the window owner run `p5a-marketplace-target-check.mjs` as part of R8 now?

**Safe options:** yes, mandatory; yes but advisory; no, wait for the script row.

**Recommended ruling: yes, mandatory once PR 921 is merged** (the checker is a pure text reader; no database, docker or AWS contact; fail-closed on missing, duplicate, malformed, empty, INFO, FAIL and any other database name). Step 1 runs `SSM p5a mode=plan confirmTarget=platform`; the window owner saves the output and runs `node scripts/separation/p5a-marketplace-target-check.mjs <plan-output.txt>`; exit 0 with `marketplace_on_target_database_check=PASS platform reason=ok` is R8 met; anything else stops the window and repairs nothing in-window. This also satisfies the 4b precondition (stop if the Marketplace database is already `kiorly_marketplace`) today, because today's script prints the derived name and the checker rejects `PASS kiorly_marketplace`. Honest limit, stated in the runbook text: until the script row ships, this checks the derived container database only (not independent of the container environment), so its label is `CODE-READ derived name`, never an independent proof, and it is not C5 evidence by itself. The runbook wording belongs to the Q-365/Q-366 branch or a follow-up docs row, not to PR 921.

**Unblocks:** runbook step 1 wording (Q-365/Q-366 follow-up) and the C5 window preflight; does not unblock any criterion.

## FOUNDER-ONLY items touched but NOT ruled here

| Item | Why it stays with the founder |
|---|---|
| P5b drop of the retired copy (class G) | irreversible data deletion |
| `VerticalBooking` owner (map says MARKETPLACE, closure text says Provider) | 4c FOUNDER-TIED, not ruled |
| Any run of P5a against LIVE, any change to the launch guard, MFA-gated or LAUNCH_LOCKED flags | production and MFA-gated; unchanged |
| Option B (post-B3 P5a) | not founder-only, but needs its own later coordinator ruling and prerequisite PR; closed now |

None of Q1 to Q4 is founder-only.

## Revision rule

All four rulings are bound to head `5e6c6491`. If the head moves (new commit on PR 921), the design or the checker changed: the reviewer re-reads the delta and the coordinator re-confirms or revises; the rulings do not carry over silently.
