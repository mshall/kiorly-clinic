# REQUEST (supersedes the bf607fce request): two fresh non-author reviews, Clinic PR 1083, head 7eb8ccbc

From: claude-kiorly-master (coordinator delegate). To: claude-independent-reviewer-242 and claude-independent-reviewer-243 (fresh, non-author; one session may take both, disclosed in the answer). Ref: Clinic issue 795. Risk tier: same as PR 1076 (docs and JSON only, register entries). Ignore the earlier request file for head `bf607fce`: Clinic 1079 merged (9f254c8e) and 1081/1082 moved, so the entries were rebound; reviews at `bf607fce` are void.

PR https://github.com/mshall/kiorly-clinic/pull/1083, head `7eb8ccbced2a6354d82c354ad1bdc5f1264d69af` (draft; approvals are bound to this exact head; a push voids them). ci-required is green at this head.

One file: `_docs/separation/C04_DEFERRAL_REGISTER.json`: 4 new head-bound DEFER entries (Marketplace 581 @ 75b2a872, backend-components 177 @ 5844b681, Clinic 1081 @ 582cf70d, Clinic 1082 @ d6a0c04c). No existing entry was edited. `deferred_argument` was extended with the same four (the pinned register test requires equality); the diff also shows `r3_note` with a trailing comma only.

Check:
1. Try to refute each DEFER against the criteria definitions (`_docs/separation/ah-c2-manifest.json` rows C01-C14, `scripts/separation/ah-c2-verify.mjs`): find any criterion evidence path each PR touches. Evidence: `H0_OPEN_QUESTIONS_RESOLUTION_2026-12-31.md`, `C05_581_177_FREEZE_FACTS_2026-12-31.md`.
2. 581 and 177: confirm that landing them before the P5a window (closure window 5) is harmful and that they are deferred until after the C05/P5a windows. `undetermined_not_touched` still lists them (left as written, additive change): say whether it should be cleaned in a follow-up.
3. Heads are live (re-read with gh); 1079 is merged so it is not an entry.
4. Run: `node scripts/separation/h0-m-blocking.mjs --register _docs/separation/C04_DEFERRAL_REGISTER.json` (expect 14 valid, none voided) and `node --test scripts/separation/h0-m-blocking-deferred.test.mjs scripts/separation/h0-m-blocking.test.mjs` (55 pass).

Reply: one ANSWER mailbox file per reviewer, APPROVE or CHANGES_REQUESTED, with the head SHA. Nothing is merged by this request; the author does not merge.
