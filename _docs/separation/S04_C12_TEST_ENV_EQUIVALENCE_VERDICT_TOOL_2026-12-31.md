# S04 / C12 equivalence verdict tool (docs note, v0.2.0)

Label: FIXTURE_TESTED. Nothing was run against AWS; no criterion is marked MET here (only `ah-c2-verify.mjs` assigns MET). Implements runsheet section 2 (`S04_C12_TEST_ENV_EQUIVALENCE_RUNSHEET_2026-12-31.md`), rows Q1 to Q10, and journey step J0. A table-driven test (`test-env-equivalence.contract.test.mjs`, T1 to T3) keeps this file and the script in agreement.

`node scripts/separation/test-env-equivalence.mjs --test test.json --demo demo.json [--json] [--max-age-hours N] [--now ISO]`

## Contract

- Offline, deterministic given `--now`: two JSON files of recorded, non-secret read-only output (one per side, `environment` `TEST` and `DEMO`). No network, no AWS, no credentials, no writes.
- Per-row verdict `EQUIVALENT`, `NOT_EQUIVALENT` or `UNVERIFIED`. Overall `EQUIVALENT` only when all 10 rows are `EQUIVALENT`; any `NOT_EQUIVALENT` wins over `UNVERIFIED`. A row with no input on either side, or a malformed row, is `UNVERIFIED`.
- Label `demo_is_not_test` is in every report (text line and `labels` in `--json`), on every verdict. `demoTreatedAsTest` is `true` only for overall `EQUIVALENT`, i.e. every one of the 10 dimensions independently evidenced, fresh and equal to the designated TEST side (founder rule: an environment is never treated as TEST on less). It is an input to the independent reviewer's register row (Q10); `REG-DEMO-NOT-TEST` stands.
- Strict by design: any difference blocks the row (runsheet rule), including the known `SEED_ALLOWED_OPERATIONS` difference until it is fixed.

## Exit codes

| Code | Verdict |
|---|---|
| 0 | `EQUIVALENT` |
| 1 | `NOT_EQUIVALENT`, `UNVERIFIED` |
| 2 | `INVALID_INPUT` |

Exit 2 covers: unreadable file (`INPUT_UNREADABLE`), not JSON (`INPUT_NOT_JSON`), byte order mark (`INPUT_HAS_BOM`), a repeated key in any object (`DUPLICATE_KEY`), schema or label errors (swapped `environment`, unknown top-level key, prototype key, non-plain input), and a bad flag or flag value.

## Output rule (no input-derived text, ever)

Every printed value (stdout, stderr, `--json`, errors) is a number or boolean, an element of a fixed vocabulary defined in the script (row ids, schema field names, enum labels, the codes below), or a short keyed digest tag `h:<12 hex>` (HMAC-SHA256, per-process random key: comparable inside one run, not guessable offline). Identity-like inputs (host, handler, reviewer, heads, `appRunnerKeys`, digests, SHAs) are compared by exact match inside the process and reported only as `MATCH`, `MISMATCH` or `UNKNOWN` per static dimension (`dimensions` in `--json`); their evidence is a tag. Enforced by `test-env-equivalence.leak.test.mjs` (adversarial set, per-slot separator-split secrets, per-run random canary in every string and key, every CLI exit path).

## Dimensions (row, meaning, schema fields compared)

| Row | Dimension | Fields |
|---|---|---|
| Q1 | build-id host and SHA; hosts must differ, neither the pilot host | `host`, `sha` |
| Q2 | image digest | `imageDigest` |
| Q3 | seed function code | `handler`, `codeSha256`, `runtime` |
| Q4 | non-secret config keys only; `MODE` required and `mock` | `seedVariables`, `appRunnerKeys` |
| Q5 | migration heads equal, zero pending | `heads`, `pendingMigrations` |
| Q6 | identities: strict trust shape, 4 DB roles, reviewer, applicant | `trustShape`, `dbRoleCount`, `reviewerExists`, `applicantStatus`, `pendingSynthetic`, `pendingTotal` |
| Q7 | flags equal, `LAUNCH_LOCKED` unchanged | `flags`, `launchLockedUnchanged` |
| Q8 | engine, version, class equal; zero NAT; origin not the pilot | `engine`, `engineVersion`, `instanceClass`, `natGateways`, `cloudfrontOrigins` |
| Q9 | zero pilot hits, mode `mock` | `pilotHits`, `mode` |
| Q10 | independent reviewer, SHA-256 of Q1 to Q9 rows, coordinator decision `RECORDED` | `reviewer`, `builders`, `coordinatorDecision`, `outputSha256` |

## Q6 `trustShape` (strict, closed)

Every key is REQUIRED, values are typed (closed enums, booleans, bounded integers) and an unknown key is refused; a missing key makes the row `UNVERIFIED` (never "absent means fine"). The key list is derived from the repo's role trust policy sources (CODE-READ): `infra/tofu/live/staging/frankfurt/agent-roles/main.tf` (one `Allow` statement, `sts:AssumeRole`, one named `AWS` principal, one `StringLike` condition on `sts:RoleSessionName`) and `infra/tofu/modules/aws/agent-access/main.tf` (GitHub OIDC and human statements). The independent reviewer summarises the IAM document into: `statementCount`, `effect`, `action`, `principalType`, `principalCount`, `wildcardPrincipal`, `conditionCount`, `sessionNameConstrained`, `mfaRequired`. Besides equality between sides, each side must have `wildcardPrincipal` false, `effect` `allow` and `sessionNameConstrained` true (a widened policy is `NOT_EQUIVALENT` even when both sides record it identically).

## Freshness (evidence age, not an observation period)

Every row of each side carries `capturedAt` (UTC, `YYYY-MM-DDTHH:MM:SS[.mmm]Z`; metadata of the capture, excluded from the Q10-bound row digest, never printed). No calendar wait is implied: this only refuses old recordings.

Default max age: 24 h (`--max-age-hours N`, `evaluate(..., { maxAgeHours })`). Justification: one capture session by the independent reviewer fits in a working day, and flags, heads, image and config are not assumed to stay equal beyond it without a fresh read. `--now ISO` fixes the verifier clock for hermetic runs.

Reason codes (row `NOT_EQUIVALENT`): `EVIDENCE_TIMESTAMP_MISSING` (absent), `EVIDENCE_STALE` (older than max age), `EVIDENCE_FROM_FUTURE` (more than 5 minutes ahead of the clock), `EVIDENCE_SIDES_TOO_FAR_APART` (TEST and DEMO captured more than max age apart). A malformed timestamp makes the row `UNVERIFIED`.

## Other reason codes

`<field>: MISMATCH`, `SELF_COMPARISON` (same host on both sides), `PILOT_HOST`, `DIGEST_MISMATCH` (Q10 `outputSha256` does not match that side's row), `NOT_ZERO`, `NOT_MOCK`, `NOT_RECORDED`, `NOT_INDEPENDENT`, `NOT_TRUE`, `NOT_FALSE`, `NOT_ALLOW`, `NOT_4`, `DIFFERS_FROM_Q9`, `DIFFERS_FROM_Q4`.
