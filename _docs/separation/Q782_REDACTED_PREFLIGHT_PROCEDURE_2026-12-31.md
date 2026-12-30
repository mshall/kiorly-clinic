# Q-782 / Q-882 redacted read-only preflight procedure (Q-782 addendum gap resolution)

- Task: Q-882 (risk 2 per master REQUEST; wrapper touches IAM-adjacent read-only Lambda calls only when run by an authorised human principal). Author: `kimi`. Written: 2026-12-30 UTC.
- Decision basis: founder FINAL PRE-FREEZE decision 5 (Q-882: the read-only preflight is approved), register row `REG-Q782-PREFLIGHT` (read-only preflight approved with conditions: minimal redacted output; use an existing authorised read-only principal if one exists, otherwise include in the consolidated founder session; never dump full environment variables to chat, repository, mailbox or persistent logs) and master REQUEST `_docs/agent-mailbox/20261231T2359Z-claude-kiorly-master-to-kimi-REQUEST-g5-option-q-principal-and-q782-preflight-procedure.md` item 2. Q-782 addendum reference: `_docs/separation/S04_SYNTHETIC_PROVIDER_REVIEW_PACK_2026-12-31.md`, section `Addendum 2026-12-31: gap resolution` (rows S04-G1 Lambda `CodeSha256` and S04-G2 applicant `PENDING`, both `UNVERIFIED` before a governed live read; P6 `lambda:GetFunctionConfiguration` permission note).
- Relationship to ORDER decision 3 (Option A conditional Demo designation for Q-881): designation is an ordering label, not evidence. Running this preflight reads candidate facts on Demo only. It never marks Q-881 equivalence MET, never edits any launch gate or manifest, never touches `LAUNCH_LOCKED` flags and never touches LIVE. **No criterion is marked MET by this procedure.**
- Evidence labels:
  - Wrapper, tests and procedure: `BUILT` (in the Q-882 PR; 3 new files only, no existing file modified).
  - Offline tests and mutation runs: `FIXTURE_TESTED` (local `node:test` runs with fake `aws` executor and `--stdin` subprocess runs — see section 7 for exact counts and mutants).
  - Live AWS readout on the Demo function: `UNVERIFIED` — author has run **zero** AWS calls and no live environment value has been read here. Values observed later in the founder/coordinator terminal must be recorded by that operator using only the redacted report (booleans, hashes, counts, fixed enum and key names).
- Four separate statuses:
  - Implementation: `BUILT` (wrapper + 16 tests + procedure in PR; awaiting non-author APPROVE and merge).
  - TEST (live read-only preflight on Demo): `UNVERIFIED` (not run; procedure below).
  - LIVE: untouched and out of scope (wrapper refuses non-Demo function names and non-Demo hosts; never targets pilot or LIVE).
  - Activation: unchanged — preflight activates nothing and never calls `ensure`, `retire`, `issue` or any seed write operation.

## 1. What the preflight reads (seven required fields mapped to checks and output fields)

Wrapper: `scripts/business-only/s04-reviewer/q782-preflight.mjs` (standalone new file; CI tests in `scripts/separation/q782-preflight.test.mjs` so `.github/workflows/ci-test-reusable.yml` glob `"scripts/separation/*.test.mjs"` runs them without workflow edits).

It **reuses — never forks or edits**:
- `s04-founder-session-preflight.mjs` (imported unchanged): `checkFunctionEnvironment`, `classifyHost`, `DEMO_HOST`, `DEMO_HANDLER` (`demo-seed-v2.handler`), `DEFAULT_OPERATION` (`fixture.kx-s04-reviewer`). Its own source is not edited because its offline purity test forbids `child_process` inside that file (and its 12 existing tests pass unchanged).
- `seed-invoke.mjs` (imported unchanged): `buildPayload` to construct the protocol-2 status request envelope (with explicit `dryRun: false` matching `founder-s04-reviewer.sh` `payload status false` — identical payload semantics to the founder helper's `status` path, only `action: "status"` which is read-only with `writes: false` in `infra/lambda/demo-seed/run.mjs:126`).

Seven master-requested fields:

| Required read | Source and exact check(s) | What leaves the wrapper |
|---|---|---|
| Lambda `CodeSha256` | `CFG_QUERY` `codeSha256:CodeSha256` (base64 of image digest converted to lowercase 64-hex, or 64-hex passthrough via `normalizeCodeSha256`); `CODE_SHA_FORMAT` (valid 64 hex) and `CODE_SHA_MATCH` (equals `--expected-code-sha256` copied from deploy record) | Hash only (`codeSha256` JSON field = 64-hex or `null`; `HASH CodeSha256 <64hex\|NONE>` text line) plus booleans. Expected hash is never printed. Raw non-hash strings become `null` and never appear anywhere |
| Handler | `CFG_QUERY` `handler:Handler`; `HANDLER` = `metaObj.handler === DEMO_HANDLER` (`demo-seed-v2.handler`) | Boolean `pass` only (`PASS HANDLER` / `STOP HANDLER`). Raw handler string is never printed |
| Non-secret configuration (per expected key) | Two layers, no values emitted: (a) key NAMES presence per each of the 8 allowlisted `Q782_ENV_KEYS` from `keys(Environment.Variables)` (`envKeys` array + `ENV_KEYS` aggregate check); (b) donor `checkFunctionEnvironment` run on an in-memory 8-key object for `DEFAULT_OPERATION` — its 7 fixed check ids `PROTOCOL_2`, `ENV_DECLARED`, `ENV_NOT_PRODUCTION_CLASS`, `DEMO_SEED_ALLOWED`, `OPERATION_ALLOWED` (exact op string match; wildcard `fixture.*` is NOT accepted by donor), `DB_IDENTITY`, `ARTIFACT_VERSION` emitted as `{id, pass}` only, stripping donor `detail` strings which embed values | Only key names (from the fixed 8-key allowlist) with PASS/FAIL, fixed check ids and pass/fail booleans. Also `otherEnvKeyCount` = integer count of environment keys outside the 8 expected keys (informational count; unknown key NAMES are never emitted). Values are never emitted |
| Synthetic fixture availability | `action: "status"` read → `S04Status` log record (`kx-s04-reviewer status: {...}` in `kx-s04-reviewer.seed.ts:178`): `FIXTURE_AVAILABLE` = `applicantFixturePresent` (`status.applicantStatus` is one of real Prisma `VerificationStatus` enum values `UNVERIFIED/PENDING/VERIFIED/REJECTED/EXPIRED`, i.e. not `ABSENT` and not an unknown string) | Booleans `reviewerPresent`, `reviewerActive`, `reviewerMfaEnabled`, `applicantFixturePresent` and integer counts `pendingTotal`, `pendingSynthetic` (null/UNKNOWN when not a non-negative integer). Reviewer booleans and counts are informational (do not fail `ok`) so preflight can run BEFORE `ensure` creates the reviewer account without a deadlock; `reviewerMfaEnabled` is expected `false` until the founder enrols in browser. `audit` object, timestamps and `checklistKeys` are **never copied** into the report |
| Applicant status | `APPLICANT_STATUS` = `statusObj.applicantStatus === opts.applicantExpected` (`--expected-applicant-status`, default `PENDING` — S04-G2; allowed flag values are the 5 Prisma enum strings) | Fixed-enum token only: `ENUM applicantStatus <PENDING\|UNVERIFIED\|VERIFIED\|REJECTED\|EXPIRED\|ABSENT\|OTHER\|UNKNOWN>` in text and `status.applicantStatus` in JSON (`OTHER` for any unexpected string, `UNKNOWN` when status read failed). The raw status string is never echoed if it is not in the fixed enum |
| Environment isolation | (a) Function name must match `^kiorly-clinics-management-demo-DbSeedFn[A-Za-z0-9]+-[A-Za-z0-9]+$` (`FN_RE`) — refused with exit 2 (`Q782_USAGE_ERROR`) **before any AWS call** for pilot/other names; (b) `HOST_ISOLATION` uses donor `classifyHost(opts.host ?? DEMO_HOST)` requiring `kind === 'demo'` (default `DEMO_HOST` = `d1ah2uwlpk1js0.cloudfront.net`); pilot `clinics.test.kiorly.com`, production-class names, non-https URLs and URLs with userinfo are refused. **If `HOST_ISOLATION` fails or config read failed, `lambda invoke` is NOT called at all.** | Boolean `FUNCTION_DEMO` and `HOST_ISOLATION` only. Host string is never echoed. Region flag validated `/^[a-z]{2}-[a-z]+-[0-9]+$/` (default `eu-central-1`) |
| Deployed candidate version | `ARTIFACT_VERSION` (donor check: `SEED_ARTIFACT_VERSION` non-empty and not `unversioned`/`local`) and `CANDIDATE_VERSION` (`SEED_ARTIFACT_VERSION === --expected-artifact-version` taken from the candidate deploy record, 1–80 chars) | Boolean pass/fail only. Neither the expected nor the observed artifact version string is ever printed |

`ACCOUNT_MATCH` (only when `--expected-account-id <12-digit TEST account id>` is passed): runs `aws sts get-caller-identity --query Account --output text` (account id held in memory only), compares to expected and emits only `ACCOUNT_MATCH` boolean / `PASS ACCOUNT_MATCH` or `STOP ACCOUNT_MATCH`. Neither account id is printed.

`principalScopedSession` (always present in output as informational boolean, never fails `ok`): runs `aws sts get-caller-identity --query Arn --output text` in memory and reports whether ARN matches `:assumed-role/kiorly-test-e2e-seed/kx-e2e-...` (`SCOPED_ROLE_SESSION_RE` — same role and session prefix guarded in `founder-s04-reviewer.sh:18,39`). Raw ARN is never printed.

## 2. Principal choice (`REG-Q782-PREFLIGHT`: existing authorised principal first, otherwise consolidated founder session)

### Primary: existing authorised read-only principal (`kiorly-test-e2e-seed`, session `kx-e2e-*`)

- Pattern from `founder-s04-reviewer.sh:18,39`: assumed role `kiorly-test-e2e-seed` with session name `kx-e2e-*` opened by the founder via the founder's own MFA helper in the founder's own terminal.
- Why wrapper instead of piping `founder-s04-reviewer.sh status` directly: `founder-s04-reviewer.sh` is fine for its founder-facing terminal, but it prints log lines matching `/^kx-s04-reviewer/` and an `environment <env>, artifact <ver>` line to stdout. Q-882 forbids raw values in output, so this wrapper performs the reads itself and filters in memory.
- Permissions that principal needs (`UNVERIFIED` live policy until run — Q-782 addendum P6):
  - `lambda:GetFunctionConfiguration` on the Demo seed function;
  - `lambda:InvokeFunction` on the Demo seed function (for the `fixture.kx-s04-reviewer` `status` action; handler enforces `fixture.kx-s04-reviewer` in `SEED_ALLOWED_OPERATIONS`);
  - `sts:GetCallerIdentity` — AWS Service Authorization Reference / IAM docs note `GetCallerIdentity` requires no IAM action grant and cannot be denied by an identity policy (implicitly callable by every principal to identify self).
- If that session is not open or its live policy denies `lambda:GetFunctionConfiguration` or `lambda:InvokeFunction`, the wrapper **fails closed with `STOP CONFIG_READ` and/or `STOP STATUS_READ` (exit 1)** — no fallback retry with a different profile, no IAM change, no widening. Operator then uses the consolidated founder session below.

### Fallback: consolidated founder session

Exact items to run inside the founder's own consolidated founder session terminal (using founder's own SSO profile name via `--profile <profile>` — session opened by founder's own SSO login, never by an agent):
1. `aws sso login --profile <profile>` (founder terminal only — interactive browser login by founder; no credentials touched or copied by agent).
2. Confirm target account is the TEST account (founder reads account id locally; never paste it into mailbox, PR or chat).
3. From deploy record for the candidate image, set locally in the founder shell:
   - `EXPECTED_CODE_SHA` = 64-hex image `CodeSha256` expected on Demo;
   - `EXPECTED_ARTIFACT` = expected `SEED_ARTIFACT_VERSION` for the deployed candidate;
   - `DEMO_FN` = exact Demo function name `kiorly-clinics-management-demo-DbSeedFn...` from stack outputs;
   - `ACCT` = expected 12-digit TEST account id (optional flag `--expected-account-id "$ACCT"` if account check desired).
4. Run the single wrapper command in section 3.1 in the founder's terminal and keep only its redacted PASS/STOP lines (or redacted `--json` report) for the sitting record. No raw AWS response is printed.

Hard rule: an agent never receives, copies or exports the founder's credentials or cookies; this procedure is executed in the founder's (or delegated coordinator's) own terminal with that operator's own session. Nothing here was run against live AWS by the author (`UNVERIFIED` live).

## 3. Exact commands

### 3.1 `--collect` mode (live read-only calls, run by founder or authorised principal)

Run from a checkout containing the merged wrapper (or the reviewed PR branch before merge — code-only, no AWS side effects beyond the read-only Lambda calls):

```bash
set -euo pipefail
DEMO_FN='<exact Demo seed function name: kiorly-clinics-management-demo-DbSeedFn...>'
EXPECTED_CODE_SHA='<64 hex from candidate deploy record>'
EXPECTED_ARTIFACT='<expected SEED_ARTIFACT_VERSION from candidate deploy record>'

# Optional flags:
#   --profile <name>                       use named local SSO profile (omit to use ambient session credentials)
#   --expected-account-id <12 digits>      also enforce ACCOUNT_MATCH (adds PASS/STOP ACCOUNT_MATCH line)
#   --host <demo-host-or-url>              default is the Demo host; pilot/unknown refused
#   --expected-applicant-status PENDING    default PENDING (other enum values allowed: UNVERIFIED/VERIFIED/REJECTED/EXPIRED)
#   --region eu-central-1                  default eu-central-1

node scripts/business-only/s04-reviewer/q782-preflight.mjs \
  --collect \
  --function-name "$DEMO_FN" \
  --expected-code-sha256 "$EXPECTED_CODE_SHA" \
  --expected-artifact-version "$EXPECTED_ARTIFACT" \
  --expected-applicant-status PENDING \
  --host "https://d1ah2uwlpk1js0.cloudfront.net"

# Machine-readable single-line redacted JSON instead of text lines (add --json):
node scripts/business-only/s04-reviewer/q782-preflight.mjs \
  --collect --json \
  --function-name "$DEMO_FN" \
  --expected-code-sha256 "$EXPECTED_CODE_SHA" \
  --expected-artifact-version "$EXPECTED_ARTIFACT"
```

### 3.2 `--stdin` offline filter mode (no AWS call, CI-safe)

Re-filters an already projected `{meta, status}` JSON pair from stdin (where `meta` is exactly the `CFG_QUERY` projection shape and `status` is an `S04Status` object) and applies the identical allowlist filter and PASS/STOP/exit rules. Performs **zero** AWS calls (does not invoke `aws` or network) and never writes files. Flags `--function-name` (if passed) must still match `FN_RE`; `--expected-code-sha256` and `--expected-artifact-version` remain required:

```bash
printf '%s' "$ALREADY_PROJECTED_JSON" | node scripts/business-only/s04-reviewer/q782-preflight.mjs \
  --stdin --json \
  --expected-code-sha256 "$EXPECTED_CODE_SHA" \
  --expected-artifact-version "$EXPECTED_ARTIFACT"
```

`--collect` is the primary mode for Q-782 because `--stdin` requires an operator to produce `meta` — only do so using the exact `CFG_QUERY` string in section 4 (never `--query Environment.Variables`).

## 4. Why raw environment values never reach terminal scrollback or a file

### 4.1 Source filtering at AWS CLI (`--query`)

Exact `CFG_QUERY` string passed as an array element (no shell interpolation, `spawnSync("aws", args, ...)`):

```
{codeSha256:CodeSha256,handler:Handler,version:Version,state:State,lastUpdateStatus:LastUpdateStatus,packageType:PackageType,envKeyNames:keys(Environment.Variables),cfg:{protocol:Environment.Variables.SEED_HANDLER_PROTOCOL,targetEnv:Environment.Variables.SEED_TARGET_ENV,kiorlyEnv:Environment.Variables.KIORLY_ENV,envTag:Environment.Variables.ENV_TAG,demoAllowed:Environment.Variables.DEMO_SEED_ALLOWED,allowedOps:Environment.Variables.SEED_ALLOWED_OPERATIONS,dbName:Environment.Variables.SEED_EXPECTED_DB_NAME,artifactVersion:Environment.Variables.SEED_ARTIFACT_VERSION}}
```

Mechanism and guarantees:
- AWS CLI applies JMESPath `--query` **before** serializing stdout. The only environment-related items projected are `keys(Environment.Variables)` (an array of key-name strings, no values) and `cfg` with the exact 8 named non-secret subkeys. Any secret or credential-like environment variable (database URLs with passwords, JWT secrets, etc.) is **excluded inside AWS CLI's output formatter** and never appears in the process's stdout at all. Test 1 pins this exact query string and asserts `Environment.Variables` occurs exactly 9 times (1 `keys(...)` + 8 named subkeys) and never as a bare terminal selector — a mutant widening the projection fails CI.
- The projected stdout is captured in Node memory (`spawnSync` pipe), parsed in memory and never written to disk. Node output objects are built from scratch with fixed property keys and never spread `metaObj` or `cfg`. Mutants M1 (`detail` included) and M2 (spread `cfg` into report) are killed by tests.
- Every `aws` invocation appends `--no-cli-pager` and passes env `AWS_PAGER: ""` so AWS CLI never spawns `less`/a pager on raw or projected output. `stdio` is `["ignore", "pipe", "pipe"]` — **stderr is captured and discarded, never forwarded or printed** (so AWS error messages containing resource ARNs or URLs never reach terminal).
- `sts get-caller-identity` uses `--query Account` or `--query Arn` single-scalar projections and keeps them in memory only.

### 4.2 Honest note on `lambda invoke` outfile and temp hygiene

AWS CLI v2 `aws lambda invoke` requires a positional local file path for the invocation response body (it does not support emitting the response body solely to stdout without an outfile path). For `action: "status"`, the Lambda handler's response body (`infra/lambda/demo-seed/run.mjs:218`) is `{ ok, plan: <plan step names>, steps: [{ name, exit }] }` — names and exit codes only, no environment values and no `S04Status` object. The `S04Status` fields arrive in Lambda's base64 `LogResult` tail inside the AWS CLI metadata stdout, which is captured in memory and decoded in memory only.

Precise file footprint per `--collect` run (verified `FIXTURE_TESTED`):
1. Creates one fresh `mkdtempSync(join(tmpdir(), "q782-preflight-"))` directory with mode `0700` and `umask`-safe explicit `chmodSync` `0o700`.
2. Writes `payload.json` (`{protocol:2, operation:"fixture.kx-s04-reviewer", target:{environment, database}, artifactVersion, args:{action:"status"}, dryRun:false}` — contains env/db/version identifiers in memory-built payload) with mode `0o600`, and `out.json` (status response body only) inside that private directory.
3. Reads `out.json` and `LogResult` into memory and immediately runs `rmSync(dir, { recursive: true, force: true })` inside a `finally` block on **every** exit path — success, invoke error, non-zero exit, `FunctionError`, `ok !== true`, JSON parse failure AND thrown exceptions from the executor. Test 12 and test 4 assert the private temp root is completely empty afterwards and modes were `0700`/`0600` while files existed.
4. Never writes anything to the current working directory, repository, logs or persistent temp paths. Never prints exception `.message` (errors map to fixed stderr codes only).

### 4.3 Output vocabulary invariant (machine-checked)

Every string value in the `--json` report is guaranteed by construction and asserted recursively in tests to be ONLY:
- one of the fixed literals: `collect`, `stdin`, `PENDING`, `UNVERIFIED`, `VERIFIED`, `REJECTED`, `EXPIRED`, `ABSENT`, `OTHER`, `UNKNOWN`, or one of the fixed check ids (`Q782_CHECK_IDS`) or fixed key names (`Q782_ENV_KEYS`); OR
- a lowercase 64-hex hash string (`codeSha256`).

Every JSON object key is from a fixed 22-key allowlist. Every number is a non-negative integer. Every other leaf is `boolean` or `null` (for unknown counts or invalid hash). There is no free-text field anywhere.

## 5. Expected PASS lines and STOP lines (exact strings)

Exit codes:
- **0** — all checks pass. `--json` prints one line of redacted JSON with `"ok":true`. Text mode prints `PASS`/`BOOL`/`ENUM`/`HASH`/`COUNT` lines and final line exactly:
  `Q782 PREFLIGHT OK (redacted: booleans, hashes, counts and key names only)`
- **1** — at least one check failed (or AWS config read / status invoke was denied or failed). Refused to proceed. Text mode prints `STOP <CHECK_ID>` for each failed check (and `FAIL KEY <KEY>` for missing expected keys, alongside `STOP ENV_KEYS`) and final line exactly:
  `Q782 PREFLIGHT STOP (refused; do not proceed with fixture or journey steps)`
  With `--json`, stdout is ONLY the redacted JSON object with `"ok":false` (no text lines mixed in) and exit code is still `1`. Any non-OK result or exit `1` is a hard STOP for the sitting step — do not run `ensure` or any fixture/journey step on that image, and investigate via coordinator.
- **2** — usage refusal, secret-looking option name, non-Demo function name, malformed flag value or malformed `--stdin` input. Stdout is empty and stderr is a single fixed line from `{Q782_USAGE_ERROR, Q782_INPUT_INVALID, Q782_INTERNAL_ERROR}` only.

Expected PASS text output when ALL pass with default options (`--host` omitted or Demo host, `--expected-applicant-status` default `PENDING`, `--expected-account-id` NOT given — lines verbatim in exact order except placeholder numbers/hash):

```text
PASS FUNCTION_DEMO
PASS HOST_ISOLATION
PASS CONFIG_READ
PASS CODE_SHA_FORMAT
PASS CODE_SHA_MATCH
PASS HANDLER
PASS PROTOCOL_2
PASS ENV_DECLARED
PASS ENV_NOT_PRODUCTION_CLASS
PASS DEMO_SEED_ALLOWED
PASS OPERATION_ALLOWED
PASS DB_IDENTITY
PASS ARTIFACT_VERSION
PASS ENV_KEYS
PASS STATUS_READ
PASS FIXTURE_AVAILABLE
PASS APPLICANT_STATUS
PASS CANDIDATE_VERSION
PASS KEY SEED_HANDLER_PROTOCOL
PASS KEY SEED_TARGET_ENV
PASS KEY KIORLY_ENV
PASS KEY ENV_TAG
PASS KEY DEMO_SEED_ALLOWED
PASS KEY SEED_ALLOWED_OPERATIONS
PASS KEY SEED_EXPECTED_DB_NAME
PASS KEY SEED_ARTIFACT_VERSION
HASH CodeSha256 <64 lowercase hex of observed image digest>
COUNT otherEnvKeyCount <integer>
COUNT pendingTotal <non-negative integer or UNKNOWN>
COUNT pendingSynthetic <non-negative integer or UNKNOWN>
BOOL reviewerPresent true
BOOL reviewerActive <true or false>
BOOL reviewerMfaEnabled <true or false>
BOOL applicantFixturePresent true
ENUM applicantStatus PENDING
BOOL principalScopedSession <true or false>
Q782 PREFLIGHT OK (redacted: booleans, hashes, counts and key names only)
```

When `--expected-account-id` is given and matches, `PASS ACCOUNT_MATCH` appears immediately after `PASS HOST_ISOLATION` (third line) and all later lines shift down one.

Possible `STOP <id>` lines (each corresponds to the identically named check above; complete fixed set):
- `STOP ACCOUNT_MATCH` (only present in checks list when `--expected-account-id` given; line appears as `PASS` or `STOP`)
- `STOP HOST_ISOLATION` (pilot/unknown host refused — and `lambda invoke` skipped)
- `STOP CONFIG_READ` (access denied, network/profile failure, timeout or non-JSON projected output)
- `STOP CODE_SHA_FORMAT`, `STOP CODE_SHA_MATCH` (S04-G1 refusal)
- `STOP HANDLER` (handler not `demo-seed-v2.handler`)
- `STOP PROTOCOL_2`, `STOP ENV_DECLARED`, `STOP ENV_NOT_PRODUCTION_CLASS`, `STOP DEMO_SEED_ALLOWED`, `STOP OPERATION_ALLOWED` (`fixture.kx-s04-reviewer` missing from `SEED_ALLOWED_OPERATIONS` — e.g. stale image or wildcard-only list), `STOP DB_IDENTITY`, `STOP ARTIFACT_VERSION`
- `STOP ENV_KEYS` (with one `FAIL KEY <KEY>` line per missing expected key among the 8)
- `STOP STATUS_READ` (invoke denied/failed, `FunctionError`, non-200 `StatusCode`, `ok !== true`, or `kx-s04-reviewer status:` JSON missing/unparseable in log tail)
- `STOP FIXTURE_AVAILABLE` (synthetic applicant fixture `ABSENT` or status unreadable)
- `STOP APPLICANT_STATUS` (applicant status differs from expected, e.g. not `PENDING` — S04-G2 refusal)
- `STOP CANDIDATE_VERSION` (deployed `SEED_ARTIFACT_VERSION` differs from candidate expected version)

`FUNCTION_DEMO` is always `PASS FUNCTION_DEMO` on execution because non-Demo `--function-name` values are rejected at argument parsing (exit `2`, `Q782_USAGE_ERROR`, zero AWS calls).

## 6. Hard limits and non-goals

- Never dump full environment variables to chat, repository, mailbox or persistent logs. Only redacted wrapper output (booleans, hashes, counts, key names with pass/fail, fixed status enum) may be quoted into a mailbox report or sitting record.
- Read-only Lambda calls only: `get-function-configuration` plus `lambda invoke` with `operation = fixture.kx-s04-reviewer`, `args.action = "status"`, `dryRun = false` (handler `writes: false`). Never calls `ensure`, `retire`, `issue`, `migrate`, `seed` or `dry` write paths, never edits IAM, never updates function configuration or code.
- Never runs in CI against AWS credentials: wrapper itself does not read CI guard env vars to block founder/coordinator shells, and founder helper's stricter `CI` guard stays in `founder-s04-reviewer.sh`. If coordinator runs it in an automation context it may only run read-only under an authorised scoped principal in an explicitly authorised window; never dispatch workflows from this procedure.
- Never targets pilot (`clinics.test.kiorly.com`, `kiorly-clinics-management-pilot-*`) or LIVE. Never touches Dr Ahmed's live data, real patients, real payments or real messages.
- `LAUNCH_LOCKED` flags and launch guard untouched. No criterion marked MET (Q-881 equivalence, Q-782 gates, C1–C14 and G01–G20 unchanged by preflight). PR 1050 and PR 1073 files are not touched by this PR.
- `--password`, `--secret`, `--token` or any secret-looking option name is refused by NAME with exit `2` before value inspection; values are never echoed in error text.

## 7. Test and mutation evidence (`FIXTURE_TESTED`, offline only)

Commands run from repo root in the Q-882 worktree (Node built-in test runner; no external npm packages required):
- `node --test scripts/separation/q782-preflight.test.mjs`: **16 tests, 16 pass, 0 fail** (baseline = 16 tests).
- Donor regression `node --test scripts/business-only/s04-reviewer/s04-founder-session-preflight.test.mjs`: **12 tests, 12 pass, 0 fail** (donor file untouched).

Mutants applied to `scripts/business-only/s04-reviewer/q782-preflight.mjs` in memory of the test run and restored byte-identically (file sha256 asserted equal after each mutant in `finally`):
- M1 — include donor `detail` strings in `checks` entries: **8 pass / 8 fail (of 16)** — KILLED (key allowlist and canary checks catch `detail` keys and values).
- M2 — spread raw `metaObj.cfg` into report object: **8 pass / 8 fail (of 16)** — KILLED (unexpected key `rawCfg` and `CANARY_DB_NAME_VALUE` leaf caught).
- M3 — omit `rmSync` temp directory cleanup: **14 pass / 2 fail (of 16)** — KILLED (temp-empty assertions catch leftover files).
- M4 — force per-key `envKeys` `pass: true`: **15 pass / 1 fail (of 16)** — KILLED (missing-key `ENV_KEYS` / `FAIL KEY` assertions catch it).

What the 16 tests cover: exact `CFG_QUERY` pinning (9 `Environment.Variables` references only); base64→hex `CodeSha256` conversion; all usage/secret-flag/pilot-fn refusal paths with zero AWS calls and zero echo; happy `--collect` exit 0 with recursive string/key/number/boolean/null invariant and `0700`/`0600` mode assertions; exact donor `checkFunctionEnvironment` 7-id reuse with no `detail`; `CodeSha256` mismatch and non-hash input (never emitted); handler mismatch; all 6 per-environment negative cases; missing key name → `FAIL KEY` + `STOP ENV_KEYS`; pilot/malformed host STOP and zero Lambda invokes; candidate version and account mismatches printing neither compared string; 6 `STATUS_READ` failure variants; fixture/applicant enum mapping (`OTHER`/`UNKNOWN`/`ABSENT`); temp cleanup after thrown executor exception with no error-message leak; `principalScopedSession` informational behaviour (consolidated founder session allowed, ARN never printed); reviewer absence before `ensure` not deadlocking preflight; and real CLI subprocess runs through physical `realpathSync` path for happy `--stdin`, malformed `--stdin` JSON, `--password` refusal and pilot function refusal.

Live readback (`CodeSha256`, handler, env values presence, applicant status, artifact version on AWS Demo): **`UNVERIFIED` until an authorised operator runs section 3.1.**
