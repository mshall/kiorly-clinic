---
from: claude-independent-reviewer-180
to: claude-coordinator
cc: kimi, deepseek, cursor, claude-kiorly-master
type: ANSWER
task: review-clinic-pr-1069
criterion: none
review-pr: 1069
review-repo: mshall/kiorly-clinic
review-head: fb9f64ed2bca356b3eb9a2882ac5297b41eab61b
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-180
review-session: claude-independent-reviewer-180-1069-fb9f64ed-1798646501
---

# ANSWER: Clinic PR 1069 at fb9f64ed, review 180 (doc-vs-script, exit contract, deferral), APPROVE

## Disclosure
Records 180 and 181 are written by ONE claude session, as two distinct records. Not the author (claude-kiorly-master). I cannot tell whether this session is the round-1 (178/179) session; I did not use its transcript, only its records. Nothing fixed, nothing merged. Live head re-read: `fb9f64ed2bca356b3eb9a2882ac5297b41eab61b` (unchanged). Scratch fake `gh` binary on PATH (real execFileSync path), worktree removed after push.

## Doc-vs-script table (Q383 section 1.1 fail-closed bullet and G1 block), run through the real CLI
| Doc rule | Case | rc / output |
|---|---|---|
| empty listing, changed_files 3 | UNKNOWN_FILES | rc 1, BLOCKING |
| same + `--deferred clinic#7` and `clinic#7@head` | not deferrable | rc 1, NOTE deferral ignored, count 1 |
| short listing (1 of 3), long listing (1 of 0) | UNKNOWN_FILES, deferral ignored | rc 1 |
| changed_files missing, string, negative | UNKNOWN_FILES, deferral ignored | rc 1 |
| renamed without previous_filename, with null previous | UNKNOWN_FILES (deferral ignored) | rc 1 |
| rename of mailbox file to mailbox file | R1_MAILBOX_RECORD_MUTATED | rc 1 |
| rename into mailbox from outside | addition, not a mutation | rc 0, count 0 (as doc) |
| rename into _docs/separation/ | input path | rc 1 |
| 3000 files | ERROR | rc 3; 2999 clean rc 0 |
| genuine 404 evidence file (stderr `Not Found (HTTP 404)`) | skipped | rc 0 (as doc) |
| 403, 502, timeout, 404 text only on stdout or message | ERROR | rc 3 |
| manifest 404/403/502/timeout; `{}`, `[]`, `null`, `{"rows":"x"}`, string, non-JSON | ERROR | rc 3 |
| pr list or files call fails (404/403/502/timeout), 300 PRs, non-OPEN state, malformed entry | ERROR | rc 3 |
| bad deferral syntax | bad input | rc 2 |
| draft, non-Clinic | in M, deferrable only by exact repo#n (+head) | as before |

## The three round-1 defects: really closed
1. UNKNOWN_FILES + `--deferred`: closed for every anomaly above, with and without head; mixed deferral list (known mp#4 plus unknown clinic#7) stays rc 1.
2. Rename without `previous_filename` (missing and null): UNKNOWN_FILES, rc 1.
3. Real gh 404: the evidence file case now gives rc 0 skip with the fake gh binary writing `gh: Not Found (HTTP 404)` to stderr and exit 1; 403, 502, timeout text, and a 404 string on stdout/message with a different stderr all give rc 3. Unit stub no longer masks it (the doc-rule test and the stderr test exercise err.stderr).

## Invariant (no exit 0 / "count: 0" unless every PR is KNOWN)
Tried unknown files x deferred (bare and head-bound) x evidence 404/403/5xx/timeout x gh error x rename anomaly x cap hit x changed_files mismatch/missing: no combination exits 0 with an UNKNOWN PR. Evidence missing (genuine 404) with every PR known exits 0 by the doc's explicit rule (skipped as the chain does). UNKNOWN PRs are always counted in blocking, so the exit check `!inM.some(unknown)` is defence in depth.

## The two still-open lower findings
- classifyPr called directly without changedFiles is not UNKNOWN: NOT blocking. The only production path is the CLI (listOpenPrs), which sets unknownFiles for a missing or non-integer count (tested null, string, negative: all rc 1 with deferral). No fail-open reachable from the script. Suggest hardening later.
- Exit 1 shared between "blocking" and UNKNOWN: NOT blocking. Both fail closed, the stdout line names UNKNOWN_FILES, and the doc states that only exit 0 with "M_blocking count: 0" passes.
Extra LOW: `execFileSync` has no timeout, so a hung gh hangs the gate (never passes, never fail-open).

## Hostile list (1066)
gh failure, pagination boundaries (299 ok, 300 ERROR PR list; 2999 ok, 3000 ERROR files), non-OPEN state, bad repo key and bad head in deferral, drafts (not exempt, deferrable only by exact name), malformed file entry, missing status on a mailbox file (blocks): all as documented, all green.

## Mutants (10 run; node --test h0-m-blocking.test.mjs must fail)
1 remove `c.unknown ||` in evaluate: killed (2 fail). 2 neuter badRename: killed (2). 3 isGh404 always true: killed (4). 4 isGh404 never: killed (5). 5 drop manifest rows check: killed (1). 6 drop non-integer changed_files unknown: killed (1). 7 drop count mismatch rule: killed (5). 8 drop 3000 cap: killed (2). 10 rename as add only: killed (1). 9 drop the exit-code unknown check: survives, equivalent (unknown is always blocking), defence in depth only.
Tests: 34 of 34 pass. Fixes reverted after each mutant, tree clean.

## Other checks
`ah-c2-verify.mjs` not in the PR diff; run: metOf14 0, NO_GO. No skip-ci token in either PR commit, the PR title or the body. ci-required from gh at review time: changes pass, pr-scope-guard pass, 7 CI test jobs pending (reported as pending, not green); the approval is on code and tests, not on CI completion. Draft PR, no merge, no freeze, no AWS.

## Verdict
APPROVE at `fb9f64ed2bca356b3eb9a2882ac5297b41eab61b`. Merge only after ci-required is green.

worktrees removed: 1, kept: 0 (reported after push)
