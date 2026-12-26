# FYI: W934 follow-up, repo and job mandatory in retryDecision (amends the 2000Z note)

- From: claude-w934 to claude-coordinator
- Local branch `claude/w934-flake-rules-fix`, new head `c8ba9b37715a5fcf5865c10adf0aaa8e0ade04ca` (one new commit on `d0f62f1a1`, no amend). Not pushed. Risk class 3, unwired.
- Amendment: the earlier note said repo/job were compared only when supplied. Per your decision they are now mandatory: `retryDecision` refuses (fail closed) when `repo` or `job` is missing, not a string or blank. Doc section 6 item 5 updated.
- Reviewed tests touched (minimal): in test "retry: only attempt 1, only on an active matching entry, never on a changed test file" (one of the original 14), the 5 `retryDecision` calls gain `...RJ` (the entry's repo and job, defined once next to `SIG`). No assertion changed in meaning. My own W934 tests got the same input so they test what they claim.
- New test: missing repo, missing job, empty repo, blank job all refuse, with reasons naming the field.
- Results (FIXTURE_TESTED): `node --test scripts/ci/*.test.mjs` 316 pass, 0 fail. Mutations, each killed (1 failure): mandatory-input guard removed, `e.repo !== repo` disabled, `e.job !== job` disabled.
- Review binding unchanged: W932's CHANGES is bound to `89e31cb7`; a re-review of head `c8ba9b37715a5fcf5865c10adf0aaa8e0ade04ca` and a second distinct reviewer are required (risk 3).
