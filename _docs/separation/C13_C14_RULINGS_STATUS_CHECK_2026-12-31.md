# C13 / C14 rulings status check (R1, R2, R5), 31 Dec 2026

Docs only, read-only check. Source: Clinic `origin/main` `0616a5759`. No ruling, matrix or manifest edited; the coordinator decides. Labels: CODE-READ, MEASURED, UNVERIFIED. No criterion is claimed MET.

## 1. R1 (head registration rule): FIXED and re-approved

Ruling: `_docs/separation/COORDINATOR_RULINGS_BATCH_2026-12-28.md:22-43` (R1); last change `aa6b2bd3c`, unchanged since.

| Round | Review record (`_docs/agent-mailbox/`) | Verdict | Requested |
|---|---|---|---|
| 1 | `20261228T1254Z-...-review-rulings-batch-7324ad208.md:16,85,94-98` | CHANGES_REQUESTED (R1 only; R2 to R8 PASS) | F1 `verifiers` in the manifest hash; F2 the two C14 declared files in the hash clause; F3 section 6 wording and H0 at or after the Q-476 merge |
| 2 | `...T1320Z-...-r1-amended-124d7b53.md`, `...T1324Z-...-r1-f2-acec2868.md` | F2 then APPROVE at `acec2868` | input set completed |
| 3 | `...T1341Z-...-review-r1-g1-g3-601cdb06.md` | CHANGES_REQUESTED | B1: `--ref` gives `source = <sha>`, verifier needs `origin/main` (`ah-c2-verify.mjs:244`) |
| 4 | `...T1346Z-...-review-r1-b1-fix-aecb3b0e.md` | CHANGES_REQUESTED | B2: mailbox stability check must be "all `A`, `--no-renames`" |
| 5 | `...T1349Z-...-review-r1-b2-fix-aa6b2bd3.md` (verdict APPROVE, line 11) | **APPROVE at `aa6b2bd3`** | none blocking |

Code side: Q-476 merged (`7f679c793`, #948). `scripts/separation/ah-c2-reviews-from-mailbox.mjs:122` now has `source = arg('--source') ?? ref`, which is the B1 fix.

Residual (text only): the status lines of the ruling still read "(needs re-review)" at `COORDINATOR_RULINGS_BATCH_2026-12-28.md:28,30,32`, and the APPROVE at `aa6b2bd3` is not recorded in the file. Optional later reviewed PR: add "APPROVE at `aa6b2bd3` (indrev-r1-b2fix-aa6b2bd3-20261228T1349Z)". Not blocking; no recorded review exists after `aa6b2bd3` that could contradict it (UNVERIFIED for anything not in the mailbox).

## 2. R2 (300 s per-database RTO ceiling): not stale

- R2 point 2 (`COORDINATOR_RULINGS_BATCH_2026-12-28.md:75-90`): at most 300 s per TEST database, restore start to `restore-verify.mjs` exit; TEST ceiling only; LIVE or production RTO and RPO founder-only.
- Review: R2 PASS (`...T1254Z-...-7324ad208.md:86`). Code constant `DEFAULT_RTO_MAX_SECONDS = 300` (`scripts/separation/restore-gate.mjs:17`, per that review).
- Still unmet: the manifest row text says "(PROPOSAL, coordinator states the target)" (`ah-c2-manifest.json:806`), and R2 point 4 says the word PROPOSAL is removed "in a later reviewed PR" (not done). The matrix still asks for the statement.
- Wording detail: R2 point 2 says "start of the restore"; the draft `C13_RTO_AND_C14_DISPATCH_DRAFT_2026-12-31.md:42` adds "container start included". The coordinator should pick one (the draft's is the stricter reading).

## 3. R5 (C14 dispatch): matrix is stale

- R5 (`COORDINATOR_RULINGS_BATCH_2026-12-28.md:143-160`): V22.5-D8 governs, class C, delegated to the coordinator for `c14-negative-control.yml` only, eight conditions, MFA or protected-setting steps (F3) stay founder-only. Source decision: `_docs/governance/FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md:20`.
- Review: "PASS with note" (`...T1254Z-...-7324ad208.md:89`): the pin refs `c14-nc/<repo>-<sha12>` are ref pushes that D8 does not name literally. Not resolved in the ruling text (UNVERIFIED whether the coordinator answered it).
- The workflow file exists in Clinic (`.github/workflows/c14-negative-control.yml`); the other three repos are not checked here.

## 4. Proposed matrix edits (`AH_C2_MATRIX_2026-12-31.md`; not applied)

| Where | Now | Proposed |
|---|---|---|
| Row 13, "Next action" | "Coordinator states the RTO target (M6); Q-319 heads wait for the freeze" | "R2 (300 s, TEST ceiling) is ruled and review-PASSED; confirm adoption and remove PROPOSAL from the row text in a reviewed PR; Q-319 heads wait for the freeze (R1 APPROVED `aa6b2bd3`)" |
| Row 13, "Owner" | "coordinator (RTO)" | "coordinator (confirm R2 only)" |
| Row 14, "Next action" | "...Q-439 PARTIAL...; coordinator (dispatch authority)" | keep the announce and dispatch text; replace owner text with "claude (Q-439 prerequisites), coordinator executes under R5" |
| Row 14, "Blocker" | "dispatch authority is a coordinator/founder class G call" | "Authority ruled: R5 applies V22.5-D8 (class C). Still needs: frozen heads (R1/R4), R3 declared file merged, three control PRs merged, announce under R4; Q-476 merged" |
| Row 14, "Founder needed" | "Yes: class G dispatch authority" | "No, unless an MFA or protected-setting step appears (F3)" |
| Section 3 item 7 | "Coordinator RTO statement (C13 M6) and class G dispatch ruling for C14 / coordinator (founder for G)" | "Confirm R2 and R5 (already ruled, reviewed); remove PROPOSAL text / refresh stale statuses / coordinator" |
| Section 4, last bullet | "C14 dispatch authority (class G)" | remove from the founder-only list |

## 5. Still needed before C13 and C14 can be MET

C13: first scheduled `kiorly_marketplace` dump (needs window B2); 3 of 3 `daily-uploaded` dumps restored with `restore-verify.mjs` all equal; measured time at most 300 s each; registered evidence and two verifier records (one foreign family); frozen heads. The first real restore above 300 s means NOT_MET, never a raised target (draft section 2 end).

C14: announce and push hold (R4); heads frozen equal to `S0` (R1); R3 declared file merged; `ip-exposure` green at the candidate (R8); three control PRs merged; four dispatches (negative red, positive green) with run ids; two verifier records; runs last before C15.
