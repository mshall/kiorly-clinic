# Review-cycle termination: Clinic PR 1062 and PR 1082 (31 Dec 2026)

Author: claude (delegate of claude-kiorly-master). Docs only. Read-only analysis; no AWS, host or secret use; no change to any PR branch or to the round-11 fix worktree.
Directive: founder directive of 31 Dec 2026, section 5 (stop the repeated review cycles; one remediation checklist per PR).

Evidence labels used: MEASURED (I ran it at the stated head), CODE-READ (read at the stated head), FIXTURE_TESTED (a reviewer record says tests or probes passed), UNVERIFIED (not checked by me). Nothing here marks any AH-C2 criterion MET and nothing designates an environment.

## 0. Scope, heads and what I did and did not check

| Item | Value |
|---|---|
| PR 1062 live head | `a58f3995bac97ffe1921b6384ea34db9ec005288` (draft, `ci-required` and 11 checks SUCCESS, author claude-kiorly-master, risk 3). 10 heads reviewed so far; round 11 fix is in progress (uncommitted in the fix worktree; MEASURED: F1 and F2 fixes visible in its diff, not pushed, not reviewed) |
| PR 1082 live head | `28ba730e339c75ad0974a3a0422edf65b1e389f4` = rev 10 (not draft, CLEAN, `ci-required` SUCCESS, author deepseek, risk 3). 9 heads reviewed; NO review record exists at rev 10 |
| Records read | 31 mailbox files for 1062 and 17 for 1082 (reviews, requests, author answers) on `origin/main` `94725f5cc`, plus PR bodies, comments and review metadata via `gh` |
| MEASURED by me at `a58f3995` | repeated `--test`/`--demo` returns exit 0 EQUIVALENT (F1 open); synthetic fixture pair after `allowSyntheticForTests()` returns `EQUIVALENT`, `demoTreatedAsTest true` (F2 open); real Demo CDK values fail the tool's own schema (T23, section 2) |
| MEASURED by me on `origin/main` | `node scripts/separation/h0-m-blocking.mjs`: 17 blocking PRs; BOTH 1062 (code outside `_docs/`) and 1082 (`R1_INPUT_PATH_CHANGED`, file under `_docs/separation/`) are in the list |
| Not done by me | the 706-test suite, mutant runs, a real AWS capture; closure of FIXED rows is taken from the later reviewer's own re-run unless stated MEASURED |

## 1. Root causes of the repeated cycles (tested against the records, not assumed)

| # | Root cause | Evidence | Verdict on the example hypothesis |
|---|---|---|---|
| RC1 | The verifier contract was never pinned up front. The PR body says "49 tests"; the doc and the contract grew with every round. Each fresh reviewer applied their own bar and found a NEW class | Classes by round: host canonicalisation (R1 to R3), cross-row binding (R1, R3), lock-up on real data (R4), sparse arrays and secret scan (R4, R5), echo of input text (R6, R7), duplicate keys and trustShape (R7), freshness and partial evidence (R8), clock override and synthetic data (R9), CLI argv and process-global switch (R10) = about 10 classes in 10 rounds | CONFIRMED (acceptance criteria not written up front; contract not pinned) |
| RC2 | Fail-open, deny-list-first design. Secret and host handling started as regex deny-lists; each round found another variant. It closed only when redesigned as allow-list plus no-echo (schema pick, HMAC tags) | 1062: secret scan rounds R4, R5, R6, R7 (Bearer, separators, digit suffixes, lookalikes); host rounds R1, R2, R3. 1082: C4 environment-key deny-list needed 4 revisions (rev 3, 4, 5 each missed keys) until the allow-list in rev 6 (record 247 verified) | CONFIRMED (fail-open design) |
| RC3 | Fixes introduced new evidence-grade escape hatches (fix-induced regressions): each test-only knob produced a path to `EQUIVALENT` | R5 narrowed the secret scan while fixing the Q7 lock-up; `--now` and `--max-age-hours` (R8) then the 5-minute skew bug (R9, kimi B1 and 210 D-B); the example generator (R8 then R9 D-A); `allowSyntheticForTests` (R10 F2) | CONFIRMED (author mutation and regression claims too coarse: record 233 could not reproduce "815 mutants, 10 equivalent survivors": 2 non-equivalent in a 139-mutant sample) |
| RC4 | Reviewer rotation with no cumulative ledger, and verdict variance at the same head | 1062: 11 distinct Claude reviewer sessions (120/121 to 232/233) plus kimi; each built its own fuzz harness. Same-head flips: kimi APPROVE then superseding CHANGES_REQUESTED at `99d491f7` and `94a58f8e`; 1082: 247 APPROVE vs second-2207 CHANGES_REQUESTED at `77a769e1`, and 1082k APPROVE vs 1082m CHANGES_REQUESTED at `6c202652` | CONFIRMED (reviewers found new classes because there was no shared definition of a blocking finding) |
| RC5 | Doc or plan versus code or reality drift, and artefacts never executed against the real shape | 1062: doc contradicted code in R7 (#6), R8 (D5), R9 (D-A), R10 (doc gaps). The tool is FIXTURE_TESTED only; MEASURED: real Demo values do not validate (T23). 1082: commands not runnable as written (construct ids instead of CloudFormation logical ids, `STOP` that is not a command, `describe-service` printing values), and conditions unsatisfiable by construction on the real stack (C5 `EG` is `LIVE` by migration; C1 and C3 seeds; Q4 keys absent on the CDK seed function) | CONFIRMED (docs-vs-code drift) |
| RC6 | Ownership and independence churn | 1062: the session that reviewed and APPROVED at R0 (records 120/121) also wrote the fix commit `50a69ada` (self-reviewed, record 120 says so; the commit shows the checkout identity `deepseek`); author sessions and reviewer sessions rotate each round. 1082: 10 different review workers for one author | PARTLY CONFIRMED (ownership changes: yes for 1062; not the main driver) |

Net: the loop is driven by RC1 plus RC2 plus RC3 (no frozen bar, deny-list designs, fixes that add knobs). RC4 is why it never converged on its own.

## 2. PR 1062 (test-environment equivalence verifier): consolidated checklist

Round key: R0 = original head (records 120/121, fixed in `50a69ada`); R1 `50a69ada` (130/131); R2 `464cdb9b` (134/135); R3 `f1f87d7a` (142/143); R4 `564314b1` (148/149); R5 `507bf570` (162/163, kimi); R6 `99d491f7` (kimi, 166/167); R7 `94a58f8e` (kimi, 176/177); R8 `99b31de0` (kimi, 184/185); R9 `d4cebaf0` (kimi, 210/211); R10 `a58f3995` (232/233).
Class: M = MANDATORY (false EQUIVALENT or false pass, leak of input text, lock-up on real data, gate failure); NB = NON_BLOCKING. Severity is as stated by the reviewer ("n/s" = not stated). Status at `a58f3995`: FIXED (closed by a later independent re-run; I name the record), OPEN, WITHDRAWN (with evidence).

| ID | First round, reviewer | Finding | Severity (stated) | Class | Status at `a58f3995` | Acceptance test (black box, CLI unless stated) |
|---|---|---|---|---|---|---|
| T01 | R0, 120/121 | Q1 host not required to differ: same capture as TEST and DEMO gave EQUIVALENT | n/s | M | FIXED (232 re-run) | same file as `--test` and `--demo`: exit 2; same host recorded on both sides: exit 1 `SELF_COMPARISON` |
| T02 | R0, 120/121; R3 142 #3 | Q10 independence compared case/space-sensitive, then fullwidth Unicode | n/s; medium | M | FIXED (233) | reviewer `ａlice` vs builders `alice`: Q10 NOT_EQUIVALENT, exit 1 |
| T03 | R0, 120/121 | Vacuous rows (empty seed, trustShape, builders) were EQUIVALENT | n/s | M | FIXED | empty builders array: row UNVERIFIED, exit 1 |
| T04 | R1, 130 #1; R2 134; R3 142 | Q8 pilot-host check bypass: case, port, trailing dot, fullwidth, percent-encoding, ideographic dot, zero-width, subdomain | HIGH | M | FIXED (142, 232) | each spelling of `clinics.test.kiorly.com` in origins: NOT_EQUIVALENT or UNVERIFIED, never exit 0 |
| T05 | R1 130 #2; R2 134; R3 142 | Q1 self-comparison bypass by host spelling (port, userinfo, `//h`, backslash, `%2e`, decimal IP) | medium | M | FIXED (142, 232) | same host in each spelling both sides: exit 1 or 2 |
| T06 | R1 130 #3; R2 134; R3 142 #1, #2 | Q4 MODE versus Q9 mode: no cross-check; non-string MODE skipped it; MODE absent or case/space-insensitive | medium | M | FIXED (232, 233) | MODE absent, `" Mock "`, `false`, with Q9 mock: not EQUIVALENT; MODE live both sides: exit 1 |
| T07 | R1 130 #4; R8; R9 | Q10 `outputSha256` unbound, then `capturedAt` outside the digest (re-stamp without re-binding) | medium | M | FIXED (232 DIGEST_MISMATCH) | re-stamp one row without re-binding Q10: exit 1 `DIGEST_MISMATCH` |
| T08 | R4 148 #1 | Secret-key scan over flag names: Q7 could never be EQUIVALENT on the real inventory (lock-up) | n/s | M | FIXED (162, 166, 232) | all 168 real flag names on both sides: EQUIVALENT exit 0 |
| T09 | R4 148 #2; R5 162 #3 | Sparse arrays and arrays with extra named properties accepted (library path only, not reachable by `JSON.parse`) | n/s | M | FIXED (166, 232) | `evaluate()` with holes or extra props: never EQUIVALENT |
| T10 | R5 162 #1, #2 | Secret scan over-narrowed (regression of T08 fix); secret-shaped keys and `Bearer` values unscanned and echoed | n/s | M | FIXED by T12 design (184) | see T12 |
| T11 | R5, kimi B1 | `ci-required` red: secret-scan hit on a contiguous literal key in a test | n/s | M | FIXED (kimi, 232/233: all 11 checks green) | `node scripts/ci/docs-only/secret-scan.mjs .` exit 0 at the exact head |
| T12 | R6 kimi D1 and 166 D1 to D3; R7 kimi and 176 #1 | Report echoed input-derived text (raw row evidence, scan-evading secrets, separator-split secrets, key names) | n/s | M | FIXED (184 fuzz: 2584 in-process and 42 CLI runs, zero leaks; 232) | sentinel in every field and key position, all exits and both output modes: sentinel and its fragments absent from stdout and stderr |
| T13 | R6 166 D4 | TOCTOU on hostile (Proxy) objects, library only | low | NB | FIXED (snapshot, kimi probe: 0 get-traps after snapshot) | library: stateful Proxy gets exactly one read per field |
| T14 | R7 kimi #2 | Duplicate JSON keys: last wins, silently | n/s | M | FIXED (232: also after an array, unicode-escaped) | duplicate `"Q9"` key: exit 2 `DUPLICATE_KEY` |
| T15 | R7 177 #1 | Q6 `trustShape` accepted any key set | n/s | M | FIXED (kimi: nine required keys, invariants on both sides) | `{effect:'allow'}` alone: UNVERIFIED |
| T16a | R7 177 #3; R8 184 D2 | No freshness: stale or year-old evidence passed | n/s | M | FIXED (232: 24 h exact, +5 min future skew, `capturedAt` bound in digest) | 23h59m: exit 0; 24h02m: exit 1; +6 min: exit 1 |
| T16b | R7 177 #3 | No binding of Q1 sha to the frozen candidate head | n/s | NB | OPEN, documented as the reviewer's/Q10 job (doc is silent on it: add one sentence) | doc states that candidate-head binding is not checked by the tool |
| T17 | R8 184 D2; R9 kimi B1 and 210 D-B | Caller-controlled clock and max age (`--now`, `--max-age-hours`) produced evidence-grade output | n/s | M | FIXED by deletion (232: exit 2 `INVALID_ARGUMENT`) | `--now x`, `--max-age-hours 9999`: exit 2 |
| T18a | R8 184 D1 | Partial evidence accepted (1 of 168 flags; Q4 only MODE) | n/s | M | FIXED (210, 232: closed required sets derived from the inventory) | 1 flag of 168, or 5 of 6 Q4 keys: UNVERIFIED |
| T18b | R8 184 D1 | Q5 `heads` compared between sides only (not derived from the repo) | n/s | NB | WITHDRAWN-with-evidence: doc states it honestly (210 D3, 233) | n/a (documented limit) |
| T19 | R8 184 D5; R9 210 D-A | Doc recipe and example generator produced an accepted EQUIVALENT from synthetic data | n/s | M | FIXED (233: generator deleted; `SYNTHETIC_PLACEHOLDER`) | placeholder fixture through the CLI: NOT_EQUIVALENT, `demoTreatedAsTest false` |
| T20 | R9 210 D-C | Inventory keys failing the name filter dropped silently from the required set | medium | M | FIXED (232) | uppercase or 70-char key in a fixture inventory: required set empty, Q7 UNVERIFIED |
| T21 | R9 210 D-E | Test-clock verdict word still `EQUIVALENT` | low | NB | FIXED (`EQUIVALENT_TEST_CLOCK`, exit 2) | unknown verdict word maps to exit 2 |
| T22 | R7 177 #5 | No label that Demo is not TEST in the verdict | n/s | M | FIXED (`demo_is_not_test`, unconditional) | label present in text, `--json` and INVALID_INPUT output |
| T23 | R7 177 #2 (open since R7) | Schema shapes reject real values: `appRunnerKeys` requires an underscore but the real Demo App Runner sets `PORT`; Q4 values max 64 chars but the real Demo `SEED_ALLOWED_OPERATIONS` is 129 chars; `instanceClass` rejects `db.serverless` | n/s (fail closed) | M if the tool is used for evidence; NB if not (see section 6) | OPEN. MEASURED: regex run on the real CDK values returns false for `PORT` (underscore rule) and for the 129-char operations string; `db.t4g.micro` passes | run the Q4 and Q8 validators over the values taken from `infra/src/kiorly-clinics-management-stack.ts`: either all validate, or the doc states the shape limit and that the tool is FIXTURE_TESTED only |
| T24 | R1 130 #5; R7 177 #4 | Q8 omits `MultiAZ` and `PubliclyAccessible` printed by the runsheet command | n/s | NB | OPEN (doc silent; PR 1082 C2 reads `PubliclyAccessible` separately) | doc states the exclusion and where it is checked |
| T25 | R10 232 F1 | Repeated `--test` or `--demo`: first value used, later one silently ignored; exit 0 | medium | M | OPEN at the pushed head. MEASURED: `--test t.json --test d2.json --demo d.json` exit 0 EQUIVALENT. Fix visible, uncommitted, in the round-11 worktree | `--test a --test b --demo c` and `--demo a --demo b`: exit 2 `INVALID_ARGUMENT`; CLI test added |
| T26 | R10 232 F2 | `allowSyntheticForTests()` is process-global and yields `EQUIVALENT`, `demoTreatedAsTest true` on synthetic data for any importer | medium | M | OPEN at the pushed head. MEASURED: fixture pair gives `EQUIVALENT true true`. Fix visible, uncommitted (`EQUIVALENT_SYNTHETIC`) | after the call, the fixture pair is not `EQUIVALENT` and `demoTreatedAsTest` is false; exit not 0 |
| T27 | R1 to R10 (130, 134, 142, 211, 233) | Test gaps and mutant survivors (all named ones killed in later runs); residual: host label starting with digits 2 to 9, `dotnet9`, handler length boundary (both fail closed) | low | NB | OPEN (recommended: one fixture per boundary) | three boundary fixtures added |
| T28 | R7 177 #6; R8; R10 233 | Doc nits: Report fields omit `tool`; repeated-flag sentence; `EVIDENCE_SIDES_TOO_FAR_APART` nuance; integer bounds | low | NB | OPEN | doc matches the script on the contract test (T1 to T3) |
| T29 | R10 232 F3 | Informational: Q10 own `capturedAt` unbound; synthetic guard is a deny-list; no input size cap; `isMain` via symlink | info | NB | WITHDRAWN-with-evidence: reviewers state no fix required; the doc states the honest limit | n/a |

Counts, PR 1062 (consolidated; one row merges duplicate findings by two reviewers): 29 rows (T16 and T18 split in two). MANDATORY 23 rows: 20 FIXED, 3 OPEN now (T23, T25, T26). NON_BLOCKING 8 rows (T13, T16b, T18b, T21, T24, T27, T28, T29): 2 FIXED (T13, T21), 2 WITHDRAWN (T18b, T29), 4 OPEN (T16b, T24, T27, T28). Merge gates outside the table: G-1 branch contains current `origin/main` (MEASURED: the branch lacks recent main files; the author merges main and regenerates nothing by hand); G-2 `ci-required` green at the NEW exact head; G-3 PR undrafted (safe-merge refuses drafts); G-4 no skip token on any PR commit and `ah-c2-verify.mjs` untouched (both held at `a58f3995` per 233).

## 3. PR 1082 (designated TEST equivalence and isolation plan): consolidated checklist

Round key: R1 `0b29e97f`; R2 `594d2486`; R3 `c947188e`; R4 `d6a0c04c`; R5 `2248f554`; R6 `77a769e1` (247 APPROVE, second-2207 CHANGES_REQUESTED); R7 `e90af3ef` (1082j); R8 `6c202652` (1082k APPROVE, 1082m CHANGES_REQUESTED); R9 `cf2749ef` (1082m); R10 = rev 10 `28ba730e` (no review yet). Severity is not stated numerically in these records; "blocking" is the reviewer's own word.

| ID | First round, reviewer | Finding | Class | Status at `28ba730e` | Acceptance test |
|---|---|---|---|---|---|
| D01 | R1, 1081-1082 worker #1 | The TEST side is not a capture (stack does not exist; values authored to match Demo would give a false EQUIVALENT) | M | FIXED by ruling `20261230T2004Z` (Track 1) and plan wording: CODE-READ section 0 and step 4 of the plan | plan states Track 1 and that the result is a checklist, never a PR 1062 verdict |
| D02 | R1 #2 | Q4 cannot pass on the Demo stack (no `MODE` or `ENV_TAG` on the seed function) | M | FIXED: named as GAP R10 | R10 row present; every dependent row marked GAP |
| D03 | R1 #3 | Database conditions have no executable path | M | FIXED: named as GAP R11 | R11 row present; dependent rows GAP |
| D04 | R1 #4 | C6 and Q5 command reads git refs, not the database | M | FIXED: GAP, R11 | C6 marks Q5 GAP |
| D05 | R2, 1080c-1082b #1 | C4 read the wrong provider-mode source; unset mode can be real in production | M | FIXED rev 3, superseded by D08 | C4 uses the allow-list of D08 |
| D06 | R3, 1082c #1 | C4 missed `MOBILE_PUSH_MODE` | M | FIXED rev 4, superseded by D08 | as D08 |
| D07 | R4, 1082d #1 | Other real-mode keys bypassing `provider-mode.ts` | M | FIXED rev 5, superseded by D08 | as D08 |
| D08 | R5, 1080e-1082e #1 | Enumerated deny-list still incomplete (outbound URL settings) | M | FIXED rev 6 (247 verified: allow-list from the reviewed CDK stack, any extra key is FAIL until classified) | any key not in the hashed allow-list: FAIL |
| D09 | R6, second-2207 #1 | Upload bucket never checked (founder conditions 1 and 2) | M | FIXED rev 7 (1082k verified) | C2 compares `S3_UPLOAD_BUCKET` to the stack's own bucket id; boolean only |
| D10 | R7, 1082j #1 | C2 ownership commands used construct ids; commands cannot run | M | FIXED rev 8 (1082k verified: resolve by type and logical-id prefix, exactly one match, empty is STOP) | each command resolves exactly one resource; empty is STOP |
| D11 | R7, 1082j #2 | C1 upload count fail-open (per-prefix) | M | FIXED rev 8 | whole-bucket count of versions and delete markers, no prefix |
| D12 | R8, 1082m #3 | `uploads.json` persisted object keys to disk | M | FIXED rev 9 (counts-only; per cf2749ef "closed") | no command writes keys, versions ids or values to disk |
| D13 | R8, 1082m #1 | C5 cannot pass on any migrated database (`EG` market is `LIVE` by migration) | M | FIXED rev 9 (restated; closed per 1082m) | C5 text does not require "no LIVE market" |
| D14 | R8 and R9, 1082m #2 and #1 | C1, C3 and C5 ignore the seeds the Demo deploy runs (`migrate, base, demo`): base tenants, three `(DEMO)` tenants, nurse demo tenants, 13 `Shell Organization N` on an empty database | M | ADDRESSED_UNREVIEWED at rev 10. CODE-READ spot check: the named tenants exist in `seed.ts`, `seed-tenant-fields.ts`, `demo-data.ts`, `demo-specialties.ts`, `seed-rev23.ts`, `nurse-demo.seed.ts`; the deploy payload is `migrate, base, demo` (`scripts/demo-env-deploy.sh`). Completeness of the list not re-proved by me | every seed source in the deploy payload appears as a hashed identity tuple; C1, C3, C5 can pass on the declared scope |
| D15 | R9, 1082m #2 | Deployed-role policy check fail-open (names only; wildcard grants pass) | M | ADDRESSED_UNREVIEWED rev 10 (exact allow-list from the CDK template, `get-role-policy` reads, `Resource: *` on S3 or Secrets Manager FAIL, errors STOP) | policy set must equal the allow-list; any extra attached or inline policy FAILs |
| D16 | R9, 1082m #3 | C5 had no read path; `providerConfig` is a `Market` column; R11 lacked tenant-per-market counts | M | ADDRESSED_UNREVIEWED rev 10 (CODE-READ: `providerConfig` is at `schema.prisma:506`; R11 extended) | R11 returns tenant-per-market counts and a providerConfig shape boolean; C5 cites them |
| D17 | R1 to R9 (about 31 non-blocking notes) | Non-blocking bundle: `STOP` not a command; pilot grep hostname-only; key-names-only `--query` for C4; query printed `VpcId` and endpoint; flag count 168 vs 169; rollback and revocation line; `POST` in B6 and C7; legacy pilot distribution; wrong host in C8(iii); duplicated sentence; empty-safe counts | NB | Mostly FIXED across revs 2 to 10 (reviewers 247, 1082k, 1082m state each closed); one OPEN: the plan still names PR 1062 head `d4cebaf0` (live head is `a58f3995` and will move; CODE-READ: 3 occurrences) | plan says "record the exact head at use" and carries no stale head literal |

Counts, PR 1082 (consolidated): 17 rows. MANDATORY 16 rows: 13 FIXED or RULED, 3 ADDRESSED_UNREVIEWED (D14, D15, D16: open until one reviewer verifies them at the live head). NON_BLOCKING 1 bundle row (about 31 raw notes): mostly FIXED, 1 OPEN (stale 1062 head literal). No finding was WITHDRAWN. The earlier APPROVE records (247 at `77a769e1`, 1082k at `6c202652`) are bound to older heads and do not carry over.

## 4. Frozen acceptance criteria

Freeze rule: this section, at the commit SHA of this file on `origin/main`, is the frozen list. Nothing is added, removed or reworded without a written coordinator ruling. A reviewer verifies the criteria below at the exact head and records PASS or FAIL per criterion id.

### 4.1 PR 1062

| ID | Criterion (must hold at the exact head) |
|---|---|
| FC-T1 | `EQUIVALENT` (exit 0, `demoTreatedAsTest true`) only when all 10 rows exist on both sides, are schema-valid and equal per the row rule, are fresh (24 h exact, 5 min future skew, sides within 24 h), digest-bound in Q10, hosts differ, no pilot host, no placeholder (covers T01 to T07, T15, T16a, T18a, T19, T20, T22) |
| FC-T2 | Exit contract: 0 only EQUIVALENT; 1 NOT_EQUIVALENT or UNVERIFIED; 2 invalid input, usage, any other verdict word. The CLI flag set is closed: `--test`, `--demo`, `--json`, each at most once (T17, T21, T25) |
| FC-T3 | No input-derived text on stdout or stderr on any exit path (T10, T12) |
| FC-T4 | Structure fails closed: duplicate keys, BOM, prototype keys, unknown rows or keys, missing side, swapped labels (T14) |
| FC-T5 | Complete evidence: Q4 six keys, Q7 inventory-derived closed set, Q6 nine keys (T08, T15, T18a, T20) |
| FC-T6 | Real clock only. No argument, option or process-global switch can produce `EQUIVALENT` or `demoTreatedAsTest true` from caller-controlled time or synthetic data (T17, T26) |
| FC-T7 | Offline: imports only `fs`, `crypto`, `url`; no network, spawn, environment read or write |
| FC-T8 | Doc equals script on flags, exit codes, reason codes and stated limits (contract test T1 to T3 passes; T16b, T24 sentences present) |
| FC-T9 | Real-shape rule (T23): values from the real stack code validate, OR the doc states the shape limits and that the tool is FIXTURE_TESTED only and not usable for evidence until shapes are widened |
| FC-T10 | Gates: G-1 to G-4 of section 2 hold at the exact head; the suite passes; each of FC-T1 to FC-T6 has a black-box CLI test |

### 4.2 PR 1082

| ID | Criterion (must hold at the exact head) |
|---|---|
| FC-D1 | Each founder condition C1 to C10 has evidence, command, expected result, FAIL meaning and a zero-spend alternative; none missing (D01 to D04) |
| FC-D2 | Every command is syntactically valid for the real resource, read-only, prints only counts, booleans or tags, and treats any error or empty result as STOP, never as pass (D10, D11, D12, D17) |
| FC-D3 | Fail-closed by allow-list for the Demo API environment keys and for role policy sets (D05 to D08, D15) |
| FC-D4 | No condition is unsatisfiable by construction on the real stack, checked against the repo seed, CDK and migrations (D13, D14, D16) |
| FC-D5 | Every gap (R10, R11, Q3 `codeSha256`, Q8 origins, any runtime field without a read path) is named, blocks designation until ruled in writing, and is never shown as passing (D02, D03, D04) |
| FC-D6 | Track 1 ruling recorded; plan never claims a PR 1062 verdict, designation, MET, paid provisioning, or a write to LIVE or pilot (D01) |
| FC-D7 | Isolation covers database, upload bucket, secrets and role policies against the pilot identifier set (D09, D15) |
| FC-D8 | Repo gates: docs only, `ci-required` green at the exact head, no secret value, no IP-class or old-brand term, sha256 of the document stated |

### 4.3 Test for a genuine material defect after the freeze (the only way a new finding blocks)

A finding raised after the freeze is BLOCKING only if the reviewer attaches a reproduction (command and observed output at the exact head) that shows at least one of:

- M1 False pass: through the documented CLI (1062) or by following the plan literally (1082), a verdict, exit code or checklist result says PASS or EQUIVALENT while a frozen criterion is violated (a row differs, is missing, stale or synthetic; a founder condition is not met).
- M2 Leak: any input-derived value, secret, key, object key or identifier, other than a tag or fixed vocabulary, is printed or persisted.
- M3 Lock-up: a value that the real read-only command or the real stack code actually produces (cite the file and line or the command output) is rejected, or a condition cannot pass by construction, so a genuinely equivalent or isolated stack can never pass.
- M4 Unsafe or ungated: a write, network or AWS call, credential read, mutation of LIVE or pilot data, a self-approving or designation-implying statement, a red required check at the exact head, or a doc statement that makes the operator act against the code (exit code, flag).

Not blocking (recorded as NB, follow-up queue row, never a reason for another cycle): library-only paths unreachable from the CLI unless they return the evidence verdict (`EQUIVALENT` with `demoTreatedAsTest true`); over-strictness that fails closed and is not hit by a real value; mutant survivors or test gaps without an M1 to M4 black-box reproduction; doc wording; new defence-in-depth ideas; another enumeration extension where an allow-list already fails closed; facts that only the live sitting can establish (those are GAP rows with STOP rules).

A "mutant survivor" is reported as NB unless the reviewer can turn it into an M1 to M4 reproduction; then it is that M finding.

## 5. Owners, reviewers, stop rule and merge path

| Item | PR 1062 | PR 1082 |
|---|---|---|
| Implementation owner (one) | the round-11 fix agent already running (supervised by claude-kiorly-master); it is also the only agent allowed to push to the branch | deepseek (author); continues at rev 10, no ownership change |
| Independent reviewer (one) | deepseek, CROSS_FAMILY_INDEPENDENT, provided it confirms in the mailbox that it wrote or directed no commit on this PR (the commit `50a69ada` carries the checkout identity `deepseek` but was written by a Claude session per record 120). Fallback only if deepseek cannot start within the coordinator's window: one Claude reviewer with clean context that has not written or directed a commit (SAME_FAMILY_INDEPENDENT) | the 1082m review session (claude-review-worker-1082m): non-author, holds the context of the last two rounds, closes D14 to D16 itself. Not kimi or cursor (out of quota) |
| Not independent | claude-kiorly-master and its fix agent; the R0 session (120/121) as reviewer | deepseek and any supervisor of a local model that helped write it |
| What the reviewer receives | this document, the frozen list 4.1 and the M-test 4.3; reviews only the delta since the last reviewed head plus the FC list, records PASS or FAIL per FC id | this document, the frozen list 4.2 and the M-test 4.3; verifies D14, D15, D16 first |

Stop rule (per PR):

1. 1062: the round-11 fix (T25, T26 and the T23 decision, plus the T16b and T24 doc sentences) is the LAST fix round. After the push and a green exact-head CI, ONE review against the frozen list. 1082: rev 10 is the last author round; ONE review of rev 10 against the frozen list.
2. If the review finds no M1 to M4 item: APPROVE; every NB goes to ONE follow-up queue row; merge.
3. If it finds an M1 to M4 item with a reproduction: no automatic third round. The coordinator rules between (a) one bounded delta fix and a delta check by the same reviewer limited to the listed reproductions, (b) accept the limitation in writing, or (c) defer the PR (section 6). No new fuzz class, no new mutant sweep, no new reviewer.
4. Findings without a reproduction, or that fail 4.3, are recorded as NB and do not change the verdict.
5. Every review record states the head SHA, PASS or FAIL per FC id, `review-independence` (`CROSS_FAMILY_INDEPENDENT` or `SAME_FAMILY_INDEPENDENT`) and the disclosure of session and authorship.

Fastest path to merge under the existing gates:

- Current guard (`scripts/ci/safe-merge-lib.mjs`, CODE-READ): risk 3 needs 2 APPROVE records from distinct reviewer names bound to the exact head; the latest record per reviewer decides; a reviewer whose latest record at that head is not APPROVE blocks; the PR must not be a draft; head must equal `--verified-sha`. The established convention is two disclosed records from one session (Q-899 merged PR 1076 that way). So: one reviewer session files two records with distinct `review-reviewer` names at the exact head.
- After PR 1089 lands (it is risk 4, DIRTY, head `88c12617`, own review pending as Q-935, and merges under the CURRENT rules): one APPROVE record with `review-independence` suffices. Do not wait for 1089: the plan above works under both.
- Sequence 1062: fix agent pushes round 11 after merging current `origin/main` and a local green suite, then undrafts, then the single review, then `safe-merge.sh` by the coordinator. Sequence 1082: reviewer verifies D14 to D16 at `28ba730e`, then `safe-merge.sh` (CI is already green and the PR is not a draft).
- Update after rebasing on `origin/main` `98da7235a` (CODE-READ, `H0_BLOCKER_RECONCILIATION` section 1): that reconciliation classifies 1062 as MUST_LAND_BEFORE_H0 (C12) and 1082 as SAFE_TO_DEFER (no manifest row names it; its earlier deferral is void until the register r7 re-binds it; any push to 1082 after r7 voids it again). So 1062 must land; 1082 should be reviewed and merged without further pushes if possible, or deferred by r7. PR 1089 now has exact-head APPROVE records 259/260 at `88c12617` and a merge-delta re-review request at `c2382b76`. Q-936 and Q-934 were the review rows for 1062 and 1082. No time estimates are given; there is no calendar wait.

## 6. H0 and AH-C2 needs versus what can wait beyond SEPARATION_CLOSED, and shrink or split options (proposals only)

Required for H0 and AH-C2 (the frozen lists above): FC-T1 to FC-T10 for 1062 and FC-D1 to FC-D8 for 1082, plus the three open mandatory rows of 1062 and the three unverified rows of 1082. Evidence: `h0-m-blocking.mjs` lists both among the 17 in-set PRs (MEASURED); `C04_FREEZE_READINESS` and the reconciliation list 1062 as non-deferrable and 1082 as deferrable (CODE-READ).

Can wait beyond SEPARATION_CLOSED (follow-up rows, no gate): every NB row; T27 boundary tests; doc nits T28; T24 if the sentence is added; library-surface hardening beyond the CLI; implementation of R10 and R11 (they are CAPTURE prerequisites, not plan-merge prerequisites); any real two-live-stack capture (Track 2, a founder D plus E decision); the widening of tool shapes (T23) if the coordinator rules the tool is not used as H0 evidence.

Open question for the coordinator (not decided by me): the ruling `20261230T2004Z` says Track 1 (repo-anchored expected-values checklist), "never a PR 1062 verdict". If C12 evidence does not use the 1062 verdict, then 1062 is not needed for the C12 designation and T23 drops to NON_BLOCKING; the PR is already close to done, so merging it is cheaper than deferring it, unless the single review fails.

Shrink and split options:

- 1062: (S1) remove the module-level mutable `syntheticAllowed` and pass an explicit internal option from the test fixture, so the production module has no test switch (removes the T26 class for good, loses no criterion). (S2) one doc sentence that the library API is unsupported for evidence (removes the library-only review class, loses no criterion). (S3) do NOT split the test files from the tool: the tests are the acceptance evidence for FC-T1 to FC-T6.
- 1082: (S4) split the 54 KB plan into the criteria and gap register (C1 to C10, R-rows, Track 1) and a separate command pack (B1 to B7, C2 and C4 ownership and policy reads) that is shim-tested like the Q-879 appendix; most of the 16 mandatory findings were command executability, which only a runnable test can settle. Both files must merge together or the command-per-condition requirement is lost, so this reduces review risk, not scope. (S5) The file sits under `_docs/separation/`, which is why it is an H0 blocker (`R1_INPUT_PATH_CHANGED`); delivering it as a new mailbox file would avoid that, but that changes where the founder-requested plan lives, so it is a coordinator decision and I do not recommend it as a way to dodge the freeze.

Process changes proposed to stop this class of loop (for the coordinator): acceptance list in the PR body at open; one review ledger file per PR with IDs (this document is the first); a rule that no test-only knob may be reachable from an evidence-grade verdict; a design check "allow-list or no-echo, not deny-list" before the first review; run the validators over real stack-derived values before requesting review.

## 7. Safety checks on this document

No secret, ARN, account id or real host beyond names already on `origin/main`; no IP-class content; no old-brand term; commit carries the CI-skip token because it is docs only.
