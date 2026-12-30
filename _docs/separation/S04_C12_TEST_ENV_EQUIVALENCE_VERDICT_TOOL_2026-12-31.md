# S04 / C12 equivalence verdict tool (docs note, v0.4.0)

Label: FIXTURE_TESTED. Nothing was run against AWS; no criterion is marked MET here (only `ah-c2-verify.mjs` assigns MET). Implements runsheet section 2 (`S04_C12_TEST_ENV_EQUIVALENCE_RUNSHEET_2026-12-31.md`), rows Q1 to Q10, and journey step J0. A table-driven test (`test-env-equivalence.contract.test.mjs`, T1 to T3) keeps this file and the script in agreement.

`node scripts/separation/test-env-equivalence.mjs --test test.json --demo demo.json [--json]`

Three options only. There is no clock override, no max-age option and no example generator on the command line (round 9 deleted them: every optional switch is a way to a false pass). Any other token is exit 2 (`INVALID_ARGUMENT`).

## Contract

- Offline: two JSON files of recorded, non-secret read-only output (one per side, `environment` `TEST` and `DEMO`). No network, no AWS, no credentials, no writes.
- Per-row verdict `EQUIVALENT`, `NOT_EQUIVALENT` or `UNVERIFIED`. Overall `EQUIVALENT` only when all 10 rows are `EQUIVALENT`; any `NOT_EQUIVALENT` wins over `UNVERIFIED`. A row with no input on either side, or a malformed row, is `UNVERIFIED`.
- Label `demo_is_not_test` is in every report (text line and `labels` in `--json`), on every verdict. `demoTreatedAsTest` is `true` only for overall `EQUIVALENT`, i.e. every one of the 10 dimensions independently evidenced, fresh and equal to the designated TEST side (founder rule: an environment is never treated as TEST on less). It is an input to the independent reviewer's register row (Q10); `REG-DEMO-NOT-TEST` stands.
- Report fields: `tool` (the script name and version), `verdict`, `labels` (always `demo_is_not_test`, unconditional: it is the contract label, not a claim about this run), `demoTreatedAsTest`, `clockOverridden`, `syntheticAllowed`, `maxAgeHours` (absent on `INVALID_INPUT`), `errors`, `rows`. A flag given more than once (`--test`, `--demo` or `--json`, with equal or different values) is an argument error: `INVALID_ARGUMENT`, exit 2, nothing evaluated; so is any other token, including `--flag=value` forms. In `dimensions`, `host: MISMATCH` on an `EQUIVALENT` Q1 row is expected: the two sides must use different hosts (`SELF_COMPARISON` otherwise); it is not a contradiction.
- Complete evidence only (fail closed): Q7 `flags` must hold every flag of the committed inventory `_docs/flags/FLAG_INVENTORY.json` (168 names today; the set is read from the inventory, never hard-coded, and the inventory is read CLOSED: any key that is not a valid flag name, other than the one documented template family key `clinic.specialty_templates.<code>`, or a non-string key, an empty or unreadable inventory, makes the required set EMPTY so every Q7 is `UNVERIFIED`) on both sides, with boolean values; a missing, extra, unknown or mistyped flag, or an empty map, makes the row `UNVERIFIED`. Q4 `seedVariables` must hold all six keys (`SEED_TARGET_ENV`, `SEED_ALLOWED_OPERATIONS`, `DEMO_SEED_ALLOWED`, `MODE`, `KIORLY_ENV`, `ENV_TAG`); the values are compared per key, so the known `SEED_ALLOWED_OPERATIONS` difference is a `NOT_EQUIVALENT`, never an absent key. Q5 `heads` are compared between the sides only (they are not derived from the repo, so a head list that is identically short on both sides is not detected: the independent reviewer records the repo head list in the register row).
- Strict by design: any difference blocks the row (runsheet rule), including the known `SEED_ALLOWED_OPERATIONS` difference until it is fixed.

## Exit codes

| Code | Verdict |
|---|---|
| 0 | `EQUIVALENT` |
| 1 | `NOT_EQUIVALENT` |
| 2 | `UNVERIFIED`, `INVALID_INPUT` |

Fail closed by construction: exit 0 happens only when all 10 rows are positively proven from well-formed, fresh, non-placeholder input and the verdict word is exactly `EQUIVALENT`. Exit 1 means findings. Exit 2 means the tool could not check (a missing or malformed row, an unreadable file, a bad argument, an unknown verdict word). `EQUIVALENT_TEST_CLOCK` (see Freshness) exists only on the in-process API, can never be produced by the command line, and is never exit 0.

Exit 2 also covers: unreadable file (`INPUT_UNREADABLE`), not JSON (`INPUT_NOT_JSON`), byte order mark (`INPUT_HAS_BOM`), a repeated key in any object (`DUPLICATE_KEY`, including a key repeated after an array), schema or label errors (swapped `environment`, unknown top-level key, prototype key, non-plain input) and `INVALID_ARGUMENT` (unknown token, missing value).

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

Every row of each side carries `capturedAt` (UTC, `YYYY-MM-DDTHH:MM:SS[.mmm]Z`; part of the row, so it is covered by the Q10-bound row digest and re-stamping a recording is a `DIGEST_MISMATCH`; never printed). No calendar wait is implied: this only refuses old recordings.

Fixed max age: 24 h. It is a constant (`MAX_AGE_HOURS`), not an option: nothing can raise it and nothing can lower it. Justification: freshness here is a measurable evidence-age criterion, not a calendar wait (pre-launch evidence gates, `GLOBAL_AGENT_OPERATING_POLICY.md` section 15); one capture session by the independent reviewer fits in a working day, and flags, heads, image and config are not assumed to stay equal beyond it without a fresh read.

The verifier clock is the REAL clock, always, on the command line. The only tolerance is for a capture stamp slightly in the future (host clock skew): up to 5 minutes ahead is accepted, 5 minutes and 1 ms is `EVIDENCE_FROM_FUTURE`. Age has no tolerance: exactly 24 h is fresh, 24 h and 1 ms is `EVIDENCE_STALE`.

The in-process API has a hermetic-test option `now`. Supplying it AT ALL (any value, even equal to the real clock) makes the run a test run: `clockOverridden: true`, `demoTreatedAsTest: false`, and a run that would be `EQUIVALENT` reports the different verdict word `EQUIVALENT_TEST_CLOCK`, so a consumer that reads only `verdict` cannot take it as evidence. A `now` that is not a safe integer is `INVALID_INPUT` (`INVALID_NOW`). The command line cannot set it.

The same holds for the placeholder guard: a library call made with the per-call option `evaluate(t, d, { allowSynthetic: true })` (strictly `true`; there is no process-wide switch) that would be `EQUIVALENT` reports `EQUIVALENT_SYNTHETIC` (with `demoTreatedAsTest: false` and `syntheticAllowed: true`), whatever the data, and never `EQUIVALENT`; the command line cannot reach it. Neither word has an exit code, so a consumer that maps through the exit table gets 2.

Reason codes (row `NOT_EQUIVALENT`): `EVIDENCE_TIMESTAMP_MISSING` (absent), `EVIDENCE_STALE` (older than 24 h), `EVIDENCE_FROM_FUTURE` (more than 5 minutes ahead of the clock), `EVIDENCE_SIDES_TOO_FAR_APART` (TEST and DEMO captured more than 24 h apart). A malformed timestamp makes the row `UNVERIFIED`.

## Synthetic and example data is never evidence

There is no example generator and no copy-and-paste input pair in this note (the earlier recipe produced `EQUIVALENT` with exit 0 from placeholder values; review 210 D-A). The tool also refuses placeholder-looking values itself: a row whose host or origin is under a reserved or example name (`test`, `example`, `invalid`, `localhost` last label, or `example.com`/`.org`/`.net`), whose sha, image digest or code hash has at most three distinct characters, or whose reviewer or builder name starts with `example`, is `NOT_EQUIVALENT` with `SYNTHETIC_PLACEHOLDER`. The guard is switched off only by the per-call library option `allowSynthetic: true`, passed by the unit-test fixture module's `evaluate` wrapper (`test-env-equivalence.fixture.mjs`, a test helper that is not a command, prints nothing and has no CLI); every report says `syntheticAllowed` and it is `false` for any command-line run.

Verified behaviour (run, not assumed): an input pair built from the fixture placeholders, run through the command line, prints `NOT_EQUIVALENT`, `demoTreatedAsTest false`, rows Q1, Q2, Q3, Q8 and Q10 with `TEST: SYNTHETIC_PLACEHOLDER; DEMO: SYNTHETIC_PLACEHOLDER`, and exits 1.

Honest limit: the tool cannot tell a forged but well-formed, high-entropy capture from a real one. Authenticity of the evidence is the independent reviewer's job (Q10: they capture the read-only command output themselves and record it in the register row); this tool only decides equivalence, freshness and completeness of what it is given.

## Producing an input

Each side is the recorded read-only output of the runsheet commands, summarised into the fields above by the independent reviewer. `outputSha256.Qn` is the sha256 of the canonical (keys sorted at every level) JSON of that side's row `Qn` including its `capturedAt`:

```
node -e "const c=o=>Array.isArray(o)?o.map(c):o&&typeof o==='object'?Object.fromEntries(Object.keys(o).sort().map(k=>[k,c(o[k])])):o;const s=JSON.parse(require('fs').readFileSync(0,'utf8'));for(const k of ['Q1','Q2','Q3','Q4','Q5','Q6','Q7','Q8','Q9'])console.log(k,require('crypto').createHash('sha256').update(JSON.stringify(c(s.rows[k]))).digest('hex'))" < test.json
```

## Other reason codes

`<field>: MISMATCH`, `SELF_COMPARISON` (same host on both sides), `SYNTHETIC_PLACEHOLDER`, `PILOT_HOST`, `DIGEST_MISMATCH` (Q10 `outputSha256` does not match that side's row), `NOT_ZERO`, `NOT_MOCK`, `NOT_RECORDED`, `NOT_INDEPENDENT`, `NOT_TRUE`, `NOT_FALSE`, `NOT_ALLOW`, `NOT_4`, `DIFFERS_FROM_Q9`, `DIFFERS_FROM_Q4`.

## Limits stated plainly (T16b, T24, T23, library use)

- Candidate-head binding is not checked by the tool: Q1 `sha` is compared between the two sides only; that it equals the frozen candidate head is the independent reviewer's job (row Q10).
- Q8 does not carry `MultiAZ` or `PubliclyAccessible`, which the runsheet command also prints. They are excluded from this tool on purpose; `PubliclyAccessible` is read separately by the PR 1082 C2 condition.
- Shapes (T23): the rows accept the values the real stack sets. Checked by test against `infra/src/kiorly-clinics-management-stack.ts` and `infra/src/env-wiring.ts`: every App Runner variable name (including `PORT` and `TZ`, which have no underscore; names are upper case with 0 to 8 underscore groups), the 129-character Demo `SEED_ALLOWED_OPERATIONS` (values are limited to 255 characters, the long-run guard still applies) and the stack's `db.t4g.micro` instance class. An instance class outside `db.<family>.<size>` (for example `db.serverless`) is refused; the stack does not use one. The tool is still FIXTURE_TESTED only: no run against two live stacks exists.
- The library API (`evaluate` and the other exports) is unsupported for evidence. Only the command line contract above (verdict words, exit codes, `demoTreatedAsTest`) is the interface; the exported functions exist for the unit tests.
