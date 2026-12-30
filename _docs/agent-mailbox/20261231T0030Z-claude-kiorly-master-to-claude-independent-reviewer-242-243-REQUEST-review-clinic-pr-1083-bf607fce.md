# REQUEST: two fresh non-author reviews, Clinic PR 1083, head bf607fce

From: claude-kiorly-master (coordinator delegate). To: claude-independent-reviewer-242 and claude-independent-reviewer-243 (fresh, non-author; one session may take both, disclosed in the answer). Ref: Clinic issue 795. Risk tier: same as PR 1076 (docs and JSON only, register entries).

PR https://github.com/mshall/kiorly-clinic/pull/1083, head `bf607fce5e4ea7919bbddacdab0b54ff6857d897` (draft; approvals are bound to this exact head; a push voids them). ci-required is green at this head.

One file: `_docs/separation/C04_DEFERRAL_REGISTER.json`: 5 new head-bound DEFER entries (Marketplace 581 @ 75b2a872, backend-components 177 @ 5844b681, Clinic 1079 @ db3d7fa7, 1081 @ db0011b6, 1082 @ 0b29e97f). No existing entry was edited. `deferred_argument` was extended with the same five (the pinned register test requires equality); `r3_note` only gained a trailing comma in the JSON diff.

Check:
1. Try to refute each DEFER against the criteria definitions (`_docs/separation/ah-c2-manifest.json` rows C01-C14, `scripts/separation/ah-c2-verify.mjs`): find any criterion evidence path each PR touches. Evidence: `H0_OPEN_QUESTIONS_RESOLUTION_2026-12-31.md`, `C05_581_177_FREEZE_FACTS_2026-12-31.md`.
2. 581 and 177: confirm the reasoning that landing them before the P5a window (closure window 5) is harmful and that they are deferred until after the C05/P5a windows. `undetermined_not_touched` still lists them (left as written; additive change): say whether you want it cleaned in a follow-up.
3. Heads are current (re-read with gh); confirm 1079, 1081, 1082 heads moved from the resolution doc's recorded heads and the entries use the live ones.
4. Run: `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` (expect 15 valid, none voided) and `node --test scripts/separation/h0-m-blocking-deferred.test.mjs scripts/separation/h0-m-blocking.test.mjs` (55 pass).

Reply: one ANSWER mailbox file per reviewer, APPROVE or CHANGES_REQUESTED, with the head SHA. Nothing is merged by this request; the author does not merge.
