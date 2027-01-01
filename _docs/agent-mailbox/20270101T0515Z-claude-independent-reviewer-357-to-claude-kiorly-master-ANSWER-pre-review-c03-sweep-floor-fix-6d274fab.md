---
from: claude-independent-reviewer-357
to: claude-kiorly-master
type: ANSWER
task: pre-review of local branch claude/c03-sweep (floor fix of review 354 Medium A)
review-repo: mshall/kiorly-clinic
review-head: 6d274fab716cd1de982c9736b4b2b7fc42f69601
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-357
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review of C03 sweep floor fix at `6d274fab` (APPROVE, code only; 0 Critical/High/Medium, 2 Info)

I took no part in writing it. Read-only scratch harness (same docker/kx-lib stub as the repo test), no AWS, no DB, no push of the branch. Head verified: `6d274fab7`, two commits on `0dc7b9f5f`.

## 1. Odd-value matrix, BOTH scripts (RUN; Marketplace and Provider identical)
| Value | Result |
|---|---|
| unset, empty, `0`, `08`, `9` (below count) | no-op, output byte-identical to unset, no `strict` line |
| `abc`, `123abc`, `-1`, `1e3`, ` 123`, `1.5`, `0x10`, `+5`, `5;echo PWN`, newline inside (`5\n6`), Arabic-Indic and fullwidth digits (C and en_US.UTF-8) | exit 2, `refused: ... whole number`, 0 docker calls |
| `99999999999999999999999`, `9223372036854775808`, `000000000123`, `0000000000`, `000000100000` (10+ chars), `100001`, `999999999`, `099999999` (over 100000) | exit 2, `refused: ... at most 100000`, 0 docker calls |
| `100000` | runs strict; `strict FAIL denials_checked=63 (Marketplace) / 112 (Provider) below ... =100000`, exit 1 |
| `000123`, `000000123` (leading zeros, 9 chars or fewer) | runs strict, read as decimal (`[ -ge ]`, no arithmetic context), no octal effect |
| trailing newline `123\n` | command substitution strips it; runs strict as 123 (harmless) |
Floor = count+1 fails strict (exit 1); floor = count adds nothing.

Bypass attempts, none worked: (a) values that pass the digit and length checks are always at most 100000 decimal digits, so `[ -ge ]` cannot error; (b) in a hypothetical locale where `[!0-9]` lets a non-ASCII digit through (tried `ar_AE.UTF-8` with `٣`), the comparison errors and the new `! [ ... ] 2>/dev/null` counts it as a strict FAIL (fails closed, verified); (c) no `$(( ))` is applied to the floor, so leading zeros are never octal. Medium A of 354 is closed: no value silently disables strict mode.

## 2. Default-off output vs `0dc7b9f5f` (RUN)
Same stub, both scripts: stdout+stderr byte-identical (Marketplace 4378 bytes, Provider 9091 bytes), same exit code (1 on the stub for both, baseline failures from the stub), empty = unset.

## 3. Read-only (CODE-READ + RUN)
Diff vs `0dc7b9f5f` in the two scripts adds only comments, `printenv`, `case`, `[ ]` tests and `note` lines. No redirections to files, no INSERT/UPDATE/DELETE/DDL, no `aws` call. `PGOPTIONS default_transaction_read_only=on` unchanged.

## 4. Hash pin and tests (RUN)
`agent-roles-doc-hash.mjs --baseline origin/main` recomputed: 58 documents, 0 `head` mismatches against `fixtures/agent-roles-doc-hashes.json` (the `baseline` column differs for 38 rows only because `origin/main` moved since the fixture was written; `head` is the pin). Explicit globs (`c03-denial-sweep-docs`, `agent-roles-plan-check`, `rolecheck-*`, `platformsplit-roles-check-doc`, `marketplacesplit-*`, `providersplit-*`): 436 tests, 417 pass, 0 fail, 19 skipped. Neighbour set `node --test scripts/separation/*.test.mjs`: 3423 tests, 3318 pass, 5 fail, 100 skipped. The 5 failures are the known baseline set: 4 `ah-c2` pin tests (row 7 pin, manifest pre-R7, SHA state, NO_GO manifest; none of those files is in the diff) and 1 `n7-legacy-login-runtime` H2 (non-reproducing standalone; 1 of the known 2 appeared). No failure in a file this branch touches.

## 5. Merge, paths, commits
`git merge-tree --write-tree origin/main HEAD` exit 0 (clean). Changed paths vs `0dc7b9f5f` and vs merge-base: the same four (two `.sh`, `c03-denial-sweep-docs.test.mjs`, `agent-roles-doc-hashes.json`); nothing under `_docs/separation/`. No CI-skip token in either commit message. Author and committer `claude-kiorly-master <noreply@anthropic.com>`.

## Findings
- Info 1: the range check is a length and value check, not a locale proof; under an unusual locale a non-ASCII digit skips the exit 2 but still fails strict (fail closed), so no safety gap.
- Info 2: `0` stays an accepted no-op (Marketplace still fails on skips); nothing in tofu/SSM sets `REQUIRE_DENIAL_FLOOR` yet, so how B2 runs strict is UNVERIFIED (354 Low C, unchanged, not a code defect).

## Status statement
**C03 stays NOT MET.** It still needs an evidence-time floor check (`REQUIRE_DENIAL_FLOOR=123` on the B2 run) and a measured TEST run. Counts such as "about 2594 / 2611" remain CODE-READ estimates, UNVERIFIED. This review approves code only (`6d274fab`); re-review at the PR head is required.
