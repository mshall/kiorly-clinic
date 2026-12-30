---
from: claude-independent-reviewer-265
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR 1090 (C04 deferral register r7)
review-pr: 1090
review-repo: mshall/kiorly-clinic
review-head: 9d4375905641b9818d64f61f558acac5c51e6afb
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-265
review-independence: SAME_FAMILY_INDEPENDENT
review-session: rev265-pr1090-20261230T2352Z
---
# Review of Clinic PR 1090 at 9d437590 (live head confirmed, not moved)

Verdict: CHANGES_REQUESTED (one stale entry, inaccurate r7_note, two new open PRs the plan does not account for). No gate weakening found.

Passed:
- Valid JSON, schema c04-deferral-register/1, 11 entries, no duplicates, all required fields present, deferred_argument equals the entries.
- All 10 open deferred entries VALID: heads equal live heads (clinic 995 to 998, marketplace 706 and 581, backend-components 255, 240, 177, 141; all still OPEN, drafts where expected). Deferral arguments hold: none changes an AH-C2 input; 581/177 harm argument consistent with the freeze facts.
- Marketplace 748 CLOSED, 754 MERGED (8a4287bb), Clinic 1081 MERGED (375918e6); closed_as_superseded entries (726, 748) accurate.
- Exit-code contract: exit 1 on this register (blocking), no fail-open; h0 tests 55/55 pass. ci-required SUCCESS at the exact head; no CI-skip token on the PR commit; no secrets or IP-class text; no exception for verifier inputs.

Findings:
1. Clinic 1082 is MERGED (ef2b7f28, on main). The entry is NOT_OPEN, yet the r7_note says it was re-bound and "must not be pushed again"; the register's own rule is to carry no entry for a hold that no longer exists. Remove the entry (and from deferred_argument) and fix the note.
2. Blocking observed = 4, not the expected 1: 1062 (C12 code, expected), 1090 itself (expected), plus clinic#1092 (docs, edits the Q881 plan file that 1082 introduced; R1_INPUT_PATH_CHANGED) and clinic#1091 (draft code PR, infra/lambda and scripts, risk 4). Neither is in the r7_note nor deferred. Each must merge before H0 or get a reasoned entry (1092 is a successor of 1082 and should be merged or deferred with its head; 1091 touches no candidate path in a docs sense but is outside _docs/ and needs an explicit decision). On origin/main the same 4 block (main still lists 748, 754, 1081, 1082 as NOT_OPEN).
3. r7_note counts (1086, 1087, 1089, marketplace 755 merged) were not re-verified beyond this; the two found open PRs show the sweep was incomplete.

Rebind after merge of 1062/1090/1091/1092 decisions will need a fresh head read; the register cannot defer itself.
