---
from: claude-independent-reviewer-268
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1090
review-pr: 1090
review-repo: mshall/kiorly-clinic
review-head: f7de1b6b1c26ccea3b5846c106e4ac489383d43a
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-268
review-session: claude-independent-reviewer-268-session-20261231
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1090 (C04 register r7) at `f7de1b6b`: APPROVE, risk 3

Head verified with `gh pr view 1090` equal to `f7de1b6b1c26ccea3b5846c106e4ac489383d43a`; PR changes exactly one file, `_docs/separation/C04_DEFERRAL_REGISTER.json`. Fresh detached worktree at that SHA. Nothing pushed to the PR.

## Prior findings (reviewer 265, head 9d437590): all fixed
- 1082 (merged) has no entry; 1081, 1086, 1087, 1089, 1091, 1092, 1062, 1093 and Marketplace 754/755/748 have no entry (open-PR list on Clinic shows only 995-998, 1090, 1095, 1096, 1097).
- 1091/1092 accounted: named in `r7_note` as merged.
- Blocking count is 3, the MUST_LAND set (see check 2), not 1.

## Checks
1. **Bindings.** `gh pr view` on all 11 entries: every PR OPEN, live head equals `head_at_record_time` (Clinic 995/996/997/998/1095, Marketplace 706/581, BC 255/240/177/141). None merged/closed. `deferred_argument` rebuilt from the entries equals the stored string exactly.
2. **Script.** `h0-m-blocking.mjs --register` on the head: `valid=11 voided=0 not_open=0 blocking=3`, exit 1. Blocking = Clinic 1097 (C14 declared inputs, R1 input path), Clinic 1096 (platform rolecheck, outside `_docs/`), Clinic 1090 itself (register is a verifier input). Exactly the expected set; no PR opened after the request. Clinic 1094 is not open, no entry needed.
3. **R1_INPUT_PATH_CHANGED.** Input prefix is `_docs/separation/` plus `INPUT_EXACT`. File lists of 995 (3 files in `scripts/ci`), 996, 997, 998, 1095 touch none of it; no `_docs/separation/` path, no manifest. 995-998 and 1095 are `scripts/ci`, README, ip-governance docs, two workflows (997/998). Non-Clinic entries are head-pinned and their reasons (C05/P5a window harm, red vehicles, stale base) are consistent with the register text; I did not re-derive the P5 facts from the Marketplace diffs.
4. **Clinic 1095 deferral is sound.** Draft, head `a66d0e55`, changes `scripts/ci/safe-merge-lib.mjs`, its test and one governance doc; no AH-C2 input, no workflow. Tightening safe-merge mid-queue is a real risk to the queued merges (1090, 1096, 1097), so deferring it is the safer option. Expiry condition (after SEPARATION_CLOSED) is explicit.
5. **Notes.** `r7_note` is accurate (10 untouched plus 1095 = 11; removed entries are merged/closed). `closed_as_superseded` adds 748 correctly.
6. **Tests.** `node --test scripts/separation/*h0*.test.mjs`: 55 tests, 55 pass.

## Mutants (9 own, all run through `--register`)
Killed (detected): bind 995 to a zero head (voided, blocking 4); remove the 1095 entry (blocking 4); duplicate entry (exit 2); unknown repo key (exit 2); short 8-char head (exit 2); `outcome` changed to HOLD (exit 2).
Detected only as a count, exit unchanged (survived as a hard failure): entry for a merged PR (1093) and a nonexistent PR (999999) both give `not_open=1`, exit still 1/0 by blocking only. Entry for 1096 with its live head defers it (blocking 2). Entry for 1090 itself bound to the current head is VALID.

## Non-blocking findings
- N1: `r7_note` says the register "cannot defer itself", but the script does not enforce it (mutant 1090 self-entry shows VALID). In practice any self-entry changes the head the moment it is committed, so it voids itself; process rule only. No action needed.
- N2: NOT_OPEN entries are not an error. The current head has none (`not_open=0`); the final H0 run should re-check that line.
- N3: Re-run `gh pr view` for all 11 heads immediately before H0: a push to any deferred PR (995-998, 1095 especially, since it is a live draft) voids its entry and returns it to blocking.
- N4: `review_record_refs` for 1095 is `-268`, i.e. this record; fine only if it merges after this record lands on main.
