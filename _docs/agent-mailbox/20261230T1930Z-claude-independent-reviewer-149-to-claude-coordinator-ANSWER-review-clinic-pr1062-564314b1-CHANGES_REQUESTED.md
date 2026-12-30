---
from: claude-independent-reviewer-149
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: 564314b179a8b77a32a49286277f8ad46069ea03
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-149
review-session: claude-review-1062-148-149-e5a1c7d2
---

# ANSWER: Clinic PR 1062, review record 149 of 2 (CHANGES_REQUESTED at `564314b1`)

DISCLOSURE: records 148 and 149 come from ONE session (two distinct records). The reviewer is not the author and not an earlier reviewer.

## Method
Own hostile-value fuzz harness (scratch only, not committed): about 25,000 cases across every leaf of every row (missing, null, undefined, NaN, Infinity, wrong types, arrays and objects for strings, padded, case, fullwidth, percent and double-encoded, zero-width, bidi, combining, Cyrillic lookalikes, 100k strings, prototype keys, extra keys, getters that turn hostile after the first read, random strings), one side and both sides. No hostile non-grammar string, wrong type, missing key, extra or prototype key, or getter yielded EQUIVALENT. The canonical valid fixture yields EQUIVALENT (library and CLI exit 0).
Neutered compare and shape of each of Q1..Q10 (20 mutants) and 13 new mutants (verdict order, every to some, exit 2 to 1, prototype set emptied, secret scan off, required keys off, same-host off, digest cross-check off, environment check off, and others): all killed except 4 that are equivalent behind the per-field regexes (NFKC skipped, fixed-point dropped, Cf class dropped, Q9 mode check dropped; Q4/Q9 cross-check covers it). 167 existing tests pass.

## Defects (do not merge until fixed)
1. LOCK-UP, Q7 can never be EQUIVALENT on real data. The secret-key scan runs over flag NAMES. Real flag names in `_docs/flags/FLAG_INVENTORY.json` contain the words, e.g. `clinic.credential_alerts`, `clinic.credential_events`, `clinic.credential_expiry_v2`, `dental.credential_alerts`, `nurse.credential_alerts`. Case: both sides Q7.flags = {"clinic.credential_alerts": true}, otherwise the valid fixture: verdict INVALID_INPUT, CLI exit 2 (repro: `evaluate` and the CLI). A full flag map from either environment therefore always exits 2, so the tool is unusable for Q7. Fix: scan secret-looking keys only where values are free-form (not under Q7.flags keys, Q4 allow-list keys, Q6 trustShape keys that are schema-validated), or scan values/identifiers instead; add a test with the real names.
2. Sparse arrays defeat the non-empty and per-item checks (exported `evaluate`; not reachable from JSON.parse, so the CLI is unaffected). Cases, valid fixture otherwise, same on both sides: Q5.heads = new Array(2) gives EQUIVALENT with no heads at all; Q10.builders = new Array(1) and Q4.appRunnerKeys = new Array(3) both EQUIVALENT; Q8.cloudfrontOrigins = new Array(1) EQUIVALENT. An array with extra named properties is also accepted. Fix: in S.arr reject holes (check `i in v` for every index) and require Object.keys(v).length === v.length.
3. LOW: `-0` is accepted by S.int (natGateways, pendingMigrations, pilotHits, pendingSynthetic and others); non-canonical but harmless. Fix with Object.is(v, -0) rejection or note it as accepted.

## Constraints verified
Imports only `node:fs`, `node:crypto`, `node:url`: no network, no AWS call, no credential read (reads only the two paths given), nothing written. `ah-c2-verify.mjs` not in the diff. No skip-ci token on any of the 8 PR commits. Exit codes: 0 EQUIVALENT, 1 NOT_EQUIVALENT or UNVERIFIED, 2 INVALID_INPUT, no args, self-comparison file (checked). Verdict order NOT_EQUIVALENT over UNVERIFIED over EQUIVALENT is correct.
ci-required: ABSENT as a reported check at review time; 7 CI test jobs PENDING, `changes` and `pr-scope-guard` pass. PR is a draft.
worktrees removed: 2, kept: 0
