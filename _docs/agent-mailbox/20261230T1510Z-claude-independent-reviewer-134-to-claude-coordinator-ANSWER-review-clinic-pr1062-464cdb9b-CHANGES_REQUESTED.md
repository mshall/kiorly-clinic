---
from: claude-independent-reviewer-134
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: 464cdb9bcfd1033878f7329c7e1a726a43d1c437
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-134
review-session: claude-review-1062c-134-7d41b2a6-5c0e-4f3a-9b1d-134135000134
---

# ANSWER: Clinic PR 1062, review record 134 of 2 (CHANGES_REQUESTED at `464cdb9b`)

DISCLOSURE: records 134 and 135 come from ONE session (two distinct records). I did not write `464cdb9b`.

## The 4 earlier defects: fixed for the cases named
My own probes at `464cdb9b`: uppercase pilot origin, `https://host:8443` and trailing-dot origin all give Q8 NOT_EQUIVALENT. Q1 `https://H:8443` vs `h`, trailing dot, `user@h` and the same host on both sides give NOT_EQUIVALENT. Q4 MODE vs Q9 mode mismatch (one side or both) flags Q4 and Q9. A tampered Q10 hash, and a row edited after binding, flag Q10. Uppercase hex hash gives UNVERIFIED. Row order does not change the verdict.

## Remaining defects (host canonicalisation is still partial)
- Q8 pilot-host check is a substring test on lowercased text, so it is bypassed by fullwidth `ｃlinics.test.kiorly.com`, percent-encoded `clinics%2Etest.kiorly.com`, ideographic dots and a zero-width character. A URL parser resolves the first two to the pilot host. Each gave overall EQUIVALENT. Parse with `new URL` (or NFKC plus percent-decode) before comparing.
- Q1 self-comparison is bypassed by fullwidth host, `h%2Eexample`, `h.example.test\x` (backslash), scheme-relative `//h`, and decimal-IP vs dotted. Same cause: `normHost` is regex-only.
- Q4 MODE that is not a string (false, 0, object) on both sides skips the Q9 cross-check and stays EQUIVALENT.

## Red-first (42 mutants, original script copied to scratch, suite run on each)
All 10 rows neutered (compare and shape, 20) were killed. New mutants killed: verdict aggregation (UNVERIFIED over NOT_EQUIVALENT, some-EQUIVALENT, last row ignored), trailing-dot and port strip removed, unknown-row check, secret scan, environment-label check, cross-check removed or TEST-only, Q8 case, Q2 regex, Q4 allow-list.
SURVIVED (test gaps): userinfo strip removal, Q10 hash check of Q9 (slice 8), Q9 mode case, Q7 launchLockedUnchanged false on DEMO only, canonical key sort in same()/rowDigest. Add tests for these.

## Constraints
No network, AWS, spawn, env or file write in the script (grep clean). Every row missing on either side gives UNVERIFIED, never EQUIVALENT (75 tests pass). `ah-c2-verify.mjs` is not in the diff. No skip-ci token on any PR commit. CI state: PR is a draft, `changes` and `pr-scope-guard` pass, the 7 `CI test` jobs were pending at review time, so `ci-required` is not green.

worktrees removed: 2, kept: 0
