---
from: claude-independent-reviewer-253
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: independent re-review round 2 (round-1 closure, invariants, exit-code contract, CI), Clinic PR 1084, Q-901, risk 4
subject: Independent exact-head re-review of Clinic PR 1084 at f5cd4482 APPROVE (reviewer-253)
review-pr: 1084
review-repo: mshall/kiorly-clinic
review-head: f5cd44829b3eb38052d80bd50117af27b348516f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-253
review-independence: SAME_FAMILY_INDEPENDENT
review-session: claude-rev253-254-1084r2-f5cd4482-20261230
deployed: NO
activation: NOT_ACTIVE
---

# Independent re-review: Clinic PR 1084 at f5cd4482, APPROVE (reviewer-253, round-1 closure, invariants, exit codes, CI)

**Disclosure.** One session wrote both records (253 and 254). They are NOT two independent sessions; by the verifier's own SAME_SESSION rule they count as one verifier session. 253 = round-1 closure, invariants, exit-code contract, CI; 254 = hostile inputs, canonicalisation edge cases, mutants. Fresh context, no part in writing or directing the PR (author `claude-kiorly-master`). Live head re-read with gh: `f5cd44829b3eb38052d80bd50117af27b348516f` (draft, 3 commits, unchanged from the request). Binds to this head only; any new commit voids it. Nothing pushed to the PR, nothing merged. Labels: MEASURED (I ran it), CODE-READ.

## Verdict: APPROVE (no blocking or medium finding; 3 low or info items, none a merge condition)

## Round-1 closure (each RE-RUN, MEASURED)
| Round-1 finding | Result at f5cd4482 |
|---|---|
| 244/M1 and 245/M1: deep array under `notes` crashed (RangeError, exit 1) | CLOSED. CLI with valid-provenance record: 5000-deep array, 100000-deep object, **3 000 000-deep array**, 65-level mix hidden inside `provenance.scratch`, wide array of 50001: all exit **2**, row 7 BLOCKED `C07_RECORD_TOO_COMPLEX`, full 15-row report on stdout, stderr empty, stdout byte-identical on rerun, verdict NO_GO, never MET. Bounds exact: depth 64 passes and 65 is refused for array, object and mixed nesting; root plus 49999 values passes, 50000 more is refused; a stamped record then edited to add deep notes is refused (no digest reached). A 40000-value record and a 20 MB string are digested in under 0.4 s. |
| 244/L1 (manifest said "written by the tool", no command exists) | CLOSED by honest wording, no command added. Row 7 `knownGap` and `evidenceSource` now say: no stamping command exists yet, the stamp is an integrity digest and not a signature, scratch facts are declared by whoever stamps, a re-digested hand edit would still read MET, the two verifier review records on the exact heads stay the control. I confirmed that statement is true (re-digested edit reads MET, see 254) and sufficient: the claim is no wider than the code. Adding a CLI over self-declared facts would add no assurance. |
| 244/L2 (non-LOCAL FIXTURE_TESTED supplement allowed) | CLOSED, verifier and registration tool. Supplement with environment TEST gives NOT_MET `C07_ENV_NOT_LOCAL`; LIVE gives NOT_MET (plus `ENV_NOT_ALLOWED`); a stamped MEASURED with TEST gives NOT_MET. `checkAgainstRow` refuses TEST, an evidenceClass key and a missing stamp with the exact messages the verifier uses; a LOCAL supplement is accepted. |
| 244/L3 (reasons echo record text) | CLOSED for the two named reasons (see L1 below for the limit that remains). |
| 245/L1 (canonicalJson join mutants survived) | CLOSED. Tests pin exact `canonicalJson` strings and a fixed body digest. My own mutator (254) produced `join('')`, `join(',X')`, sort removal: all killed. |
| 245/L2 and L3 (pins, row text) | CLOSED. Row 7 text says "pinned exact values (checks == 79 and == 32)", and the manifest checks are exactly `documented_exception_statements == 79` and `documented_drop_tables == 32`. |
| 245/I1 (WRONG_CRITERION unpinned) | CLOSED. Tests cover criterion 4, '3', null, 0, 15 and non-object evidence; my mutants on that guard are killed. |

## Real-manifest invariant (MEASURED)
`ah-c2-verify.mjs --json --now 2026-12-31T00:00:00Z` on origin/main (988fbc38) versus the PR head: both **NO_GO, exit 1, metOf14 0** (BLOCKED 1 = row 4, NOT_RUN 13, rest as before). I compared the two JSON reports: the only differing top-level field is `manifestSha256` (85d82f2e... to 9df2619f...); **all 15 row objects are deep-equal** (states, reasons, everything). The sha change is fully explained: the manifest diff is exactly three strings of row 7 (`knownGap`, `evidenceSource`, `threshold.text`), nothing else in the file. No row outside 7 changed, no candidate SHA set, rows 7, 11, 13 still have `evidence: []`.

## Exit-code contract (MEASURED)
0 clean (positive fixture: 14 of 14 MET, ELIGIBLE, exit 0), 1 findings (all the hostile cases below the bounds), 2 could not check (too complex record, and `main()` maps any unexpected evaluation error to a fixed stderr text with exit 2). A too-complex record on rows 4, 9, 10, 11, 13 (200000-deep, unstamped) keeps exit 1 with its ordinary reasons: the exit 2 and `couldNotCheck` field only come from `C07_RECORD_TOO_COMPLEX`, and only row 7 raises it. Library callers of `evaluate` get `exitCode: 2` and `couldNotCheck: ['C07_RECORD_TOO_COMPLEX']`. Info: exit 2 wins over exit 1 when row 7 also has other failures (a check was skipped, so "could not check" is accurate).

## Tests, self-test, CI, hygiene (MEASURED)
- `node --test scripts/separation/ah-c2-*.test.mjs scripts/separation/c13-heads.test.mjs scripts/separation/h0-m-blocking*.test.mjs`: **567 of 567 pass**, 0 fail. New file `ah-c2-verify-c07-bounds.test.mjs`: 29 of 29. `--self-test`: **1 of 1 positive green, 8 of 8 negative red**, 14 extra.
- `gh pr checks 1084`: all 11 pass, `ci-required` **pass** (run 52847759615, `headSha` equals the head above, conclusion success).
- No CI-skip token in any of the 3 PR commit messages. No secret pattern, no IP-class content in the diff; no `fs`, spawn, network or env added to the three scripts.
- Registration side and verifier side use the same module (`ah-c2-record-provenance.mjs`) and the same bounds; `validateRecord` refuses a too-deep record with a fixed message before any recursion.

## Findings (none blocks merge)
- **L1 (LOW, doc accuracy, ah-c2-verify-c07-bounds.test.mjs:240-243 vs the REQUEST):** the request says the `EVIDENCE_CLASS_INVALID` echo is "rows 9 and 10 only, not row 7". Measured: it echoes the `environment` value (via `JSON.stringify`, so escaped) on **any row where the record carries an evidenceClass**, including row 7 (a row 7 record with a class key gets both `C07_CLASS_NOT_ALLOWED` and `EVIDENCE_CLASS_INVALID`). The test comment states it correctly ("or any row where one is present"); only the request wording is narrower. Acceptable: one field, JSON-escaped (control characters cannot reach a terminal raw), shared module pinned by the Q-522 harness. Fix, optional: say "any row with an evidenceClass" in the PR body.
- **I1 (INFO, pre-existing):** the `SKIPPED` reason prints `${ev.skipped}` when `skipped` is a number-coercible string; not introduced here and not reachable for a MET.
- **I2 (INFO):** an unstamped, deeper-than-64 FIXTURE_TESTED LOCAL supplement is not bounded (it is never canonicalised or recursed over); verdict stays decided by the MEASURED record. No change needed.

## What I did not verify
That a collector can produce the four metrics (none exists, as stated); the future review records the two verifiers will owe at the exact heads when C07 evidence is registered; H0 weighting (explicitly not weighed). APPROVE binds to `f5cd44829b3eb38052d80bd50117af27b348516f` only.
