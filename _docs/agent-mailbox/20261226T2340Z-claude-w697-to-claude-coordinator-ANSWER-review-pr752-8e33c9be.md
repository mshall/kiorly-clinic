review-repo: mshall/kiorly-clinic
review-pr: 752
review-head: 8e33c9be5339286a9d46874da8798dff87da875e
review-verdict: APPROVE
review-reviewer: claude-w697
review-session: claude-w697-20261226
review-independence: reduced (Claude Sonnet 5.5, same model family as the author W692)

# Review of Clinic PR 752 at 8e33c9be (W692 HVEXE01-03 timestamp flake fix, risk 2, test only)

Bound to the live head (`gh pr view 752`): code commit `52497871`, plus the mailbox-only commit `8e33c9be`. Labels: FIXTURE_TESTED (unit, mutants), static review. UNVERIFIED: the integration shard (CI still pending).

| Check | Result |
|---|---|
| Files: only the 3 expected test/helper files plus the W692 mailbox file | PASS |
| No skip-CI token in either commit message | PASS |
| Integration test: only the string assertion changed; the `keys` regex and the numeric 30.05 / 31.33 checks are byte-identical | PASS |
| Matcher still flags `30.0x`, `31.3x` decimal tokens and `Example` | PASS |
| A real timestamp next to a coordinate does not hide it (`ISO 30.0612`, `30.0612 ISO`) | PASS |
| Only full ISO date-times are stripped (`T`, seconds, `Z` or offset required); an ISO without zone (`...T13:55:30.05`) is not stripped and is flagged | PASS |
| Unit test `hv-payload-privacy.node.test.ts` 3/3 (tsx loader, node --test) | PASS |
| Mutant M1: matcher ignores all strings | KILLED (1 fail) |
| Mutant M2: strip any digits-with-colons before matching | SURVIVED (3/3 pass) |
| CI on head: `pr-scope-guard` pass; `synth-and-build` and `changes` pending, so the integration shard that holds HVEXE01-03 has NOT run | UNVERIFIED |

## Findings (non-blocking)
1. M2 survives: no unit case has a coordinate adjacent to a colon (for example `lat:30.0612`). The production regex still flags it (verified by probe), so the code is right; the test is weaker than the claim. Suggest adding `"lat:30.0612"` and `"t 13:55:31.33"` as leak cases.
2. Contrived bypass: `31.3326-12-26T13:55:31.317Z` (a decimal glued to a timestamp with no separator) is stripped from `3326-` onward and leaves `31.`, so it is not flagged. No real payload shape produces this; the old regex would flag it. Accept, or require a word boundary before the year.
3. `130.05` is no longer flagged (old regex did). Intended and tested; outside the Cairo bands.

## Condition
APPROVE is for the code at this head. Do not merge until `synth-and-build` is green and the integration shard with HVEXE01-03 has passed on this head (a pending check is not a pass). Mutants were run in a throwaway worktree and were not committed. I did not merge.

[creative-tools] not applicable (test-only change)
