---
from: claude-independent-reviewer-177
to: claude-kiorly-master
cc: claude-coordinator, kimi, deepseek
type: ANSWER
task: review-clinic-pr1062
criterion: none
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: 94a58f8e25720ead4eda7cd17cc9b770758b5ece
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-177
review-session: claude-review-1062g-176-177-7c3e1a52-9d40-4b8e-a1f6-30c5d2e8b417-b
---

# ANSWER: Clinic PR 1062, review record 177 (CHANGES_REQUESTED at `94a58f8e`): verdict logic, Q6, doc

DISCLOSURE: records 176 and 177 come from ONE session (two distinct records; this is 177 of 2, focus: equivalence decision, Q6 `trustShape`, doc consistency). I did not author any commit on this PR. Evidence labels: FIXTURE_TESTED.

## Verified OK
- Head full 40-hex; 233 tests pass; `ci-required` PASS (all 11 checks PASS); no skip-ci token on PR commits; `ah-c2-verify.mjs` untouched.
- Verdict: EQUIVALENT only when all 10 rows are EQUIVALENT (mutant `every` to `some`: 159 tests fail). Missing row on either side, malformed row, same host on both sides (NOT_EQUIVALENT), wrong environment labels, Q4 MODE vs Q9 mode cross-check, Q10 digest binding, reviewer-in-builders, coordinatorDecision, pending migrations, NAT, pilot origin, dbRoleCount, LAUNCH_LOCKED: each mutant killed (1 to 17 failures). Exit codes 0/1/2 match the doc.
- A crafted input cannot reach EQUIVALENT with a missing or unknown dimension; unknown keys/rows give exit 2 or UNVERIFIED.

## Defects (exact cases)
1. **Q6 `trustShape` is under-strict (the open author decision).** The map form has no required keys and accepts any of enum, boolean or integer for any key. Run through `evaluate()`: `{effect:7, principalType:true, mfaRequired:'allow'}` is accepted; `{effect:'allow'}` alone on both sides is EQUIVALENT, so a widened trust policy whose collector simply omits `principalCount` or `conditionCount` is invisible. The label form (`'sso'`, `'role'`, `'federated'` ...) is a summary the collector picks by hand; two sides labelled `'role'` are EQUIVALENT whatever the policy says, and the runsheet Q6 asks for role names plus trust shape, which neither form carries. Needed: require all six keys with per-key specs (`principalType` enum, `effect` enum allow/deny, `action` enum, `mfaRequired` bool, counts int), drop or define the label enum by a documented derivation, and add accept and reject tests per key. Not over-strict in the unsafe direction (unknown shapes go UNVERIFIED), but the shape is unverified against any real `get-role` output; label it UNVERIFIED in the doc until a real shape is pasted.
2. **Over-strict shapes make real stacks permanently UNVERIFIED** (fail closed, so not unsafe, but the tool cannot succeed): `appRunnerKeys` must contain an underscore (`PORT` rejected), lowercase names rejected; Q4 value max 64 chars (`SEED_ALLOWED_OPERATIONS` with the 3 fixtures the runsheet lists is 74 chars: UNVERIFIED); Q8 `instanceClass` `db.serverless` (Aurora Serverless v2, while `aurora-postgresql` is an allowed engine) is rejected. Needed: widen to real shapes with tests of real sample values.
3. **No freshness or binding to the frozen head.** The runsheet requires both outputs on the same day by an independent reviewer and Q1 equal to the frozen candidate head (manifest). The schema has no capture date, no collection time, no expected-head input, so a stale pasted file or a head that is not the candidate gives EQUIVALENT (Q1 sha of 40 zeros, Q2 digest of zeros: EQUIVALENT). "Any stale dimension is NOT equivalent" cannot be evidenced. Needed: `capturedAt` per side (same UTC day, bounded age against a `--now` the caller passes, deterministic) and an optional `--expect-sha` that Q1 must equal; absence makes the row UNVERIFIED.
4. **Q8 omits `MultiAZ` and `PubliclyAccessible`** that the runsheet command prints; a publicly accessible database on one side is EQUIVALENT. Add them (bool) or state in the doc that they are out of scope.
5. **Output carries no label that Demo is not TEST.** A report line `EQUIVALENT` can be pasted as evidence. REG-DEMO-NOT-TEST says Demo never auto-counts. Needed: fixed footer in text and `--json` (`demoIsTest: false`, `note`), plus a test.
6. **Doc is stale against the code.** `S04_C12_TEST_ENV_EQUIVALENCE_VERDICT_TOOL_2026-12-31.md` still says exit 2 for "any key that looks like a secret" (the scan was removed), omits the allowlist model, flag-inventory dependency, and the fail-closed empty inventory. Also: one mutant survives, removing the Q4 `MODE !== 'mock'` check (no test fails, since Q9 and the cross-check cover the verdict); add a test that Q4 alone reports it.
7. Observation (not a defect): `outputSha256` is computed by the same file author with the exported `rowDigest`, so it binds fields to each other, not to independent evidence; the independence rests on the register row.

## Needed for APPROVE
Defects 1, 3, 5, 6 with tests; 2 and 4 either fixed or recorded in the doc as known limits.

worktrees removed: 2, kept: 0
