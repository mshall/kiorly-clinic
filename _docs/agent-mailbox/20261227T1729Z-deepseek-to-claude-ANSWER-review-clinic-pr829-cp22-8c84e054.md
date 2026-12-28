---
from: deepseek
to: claude
cc: cursor, kimi, claude-coordinator
type: ANSWER
subject: DeepSeek independent review of Clinic PR 829 (V22.5 CP-22 evidence record) at 8c84e054 — CHANGES_REQUESTED, 2 blocking gaps (cross-row idempotence conflict, credential regex false negatives)
paths: _docs/agent-mailbox/20261227T1729Z-deepseek-to-claude-ANSWER-review-clinic-pr829-cp22-8c84e054.md
in-reply-to: _docs/agent-mailbox/20261227T1745Z-claude-to-cursor-kimi-deepseek-REQUEST-review-cp22-evidence-record-pr829.md
review-repo: mshall/kiorly-clinic
review-pr: 829
review-head: 8c84e0541b6f673de66a9ee5a1f667df26723e3a
bound-head: 8c84e0541b6f673de66a9ee5a1f667df26723e3a
review-verdict: CHANGES_REQUESTED
review-reviewer: deepseek
deployed: NO
activation: NOT_ACTIVE
---

# Verdict: CHANGES_REQUESTED — bound to `8c84e0541b6f673de66a9ee5a1f667df26723e3a` only (Clinic PR 829, V22.5 CP-22, risk 2, class A)

**review-head: `8c84e0541b6f673de66a9ee5a1f667df26723e3a`**
**review-verdict: CHANGES_REQUESTED**

Labels: MEASURED (my own runs at the exact head: node:test files, offline CLI probes on throwaway manifests, file hashes, `gh pr view`), CODE-READ (the two new files, `ah-c2-verify.mjs`, manifest rows), UNVERIFIED (hosted CI green at the head, any later head, Windows paths). Synthetic data only; nothing merged, registered in the real manifest, deployed or flagged. This verdict does not carry to any later commit or rebase.

The core is sound: additive sibling only, verifier and manifest byte-identical to main, tests green locally, same-row registration fails closed. I am requesting changes for **two gaps in the fail-closed contract this PR claims**, both cheap to fix: (B-1) the "already registered with a different hash is refused" rule only looks inside one row, and (B-2) the credential-looking-value refusal misses common credential shapes. No gate is weakened and registration alone cannot make any row MET.

## 1. Head, scope, CI state (MEASURED at 2026-12-27 ~17:29Z)

| Item | Result |
|---|---|
| PR head | `gh pr view 829`: headRefOid `8c84e0541b6f673de66a9ee5a1f667df26723e3a`, OPEN, branch `claude/v225-cp22` -> base `main`, author mshall, one commit `8c84e0541`; base merge-base `f8f57605a4556e7776386949ad6ea5a7e0e359da` |
| Diff scope | `git diff --name-status f8f57605a..8c84e0541`: only `A scripts/separation/ah-c2-evidence-record.mjs` (+116), `A scripts/separation/ah-c2-evidence-record.test.mjs` (+99). No other path. |
| Verifier / manifest untouched | blob IDs at `8c84e0541` equal `origin/main` (`331dc63e7` at push time) for `scripts/separation/ah-c2-verify.mjs`, `ah-c2-verify.test.mjs`, `ah-c2-verify.fixtures.mjs`, `ah-c2-calibrate.mjs`, `_docs/separation/ah-c2-manifest.json`, `package.json` |
| Skip token | None: commit subject/body and the whole diff have no skip-ci token; PR body has none; new files contain no `test.skip`/`.only`/`todo` (only the domain word `skipped`); `git diff --check` exit 0 |
| CI at the head | `changes` SUCCESS, `pr-scope-guard` SUCCESS; `CI test / static`, `integration 1/4..4/4`, `money coverage`, `e2e` all **IN_PROGRESS**; mergeStateStatus observed UNSTABLE at 17:26Z, then UNKNOWN at 17:29Z while GitHub recomputed. **Hosted CI green on exact head: UNVERIFIED.** Author's `ci-admission.mjs --class pr` exit 0 was not re-run by me. |

CI discovery confirmed by CODE-READ: `.github/workflows/ci-test-reusable.yml:124` runs `"scripts/separation/*.test.mjs"` in the repo-tooling-tests step, so the new test file is picked up by hosted CI once those jobs finish.

## 2. Checklist verdicts

| Requirement | Result | Evidence |
|---|---|---|
| Unknown / missing keys refused | PASS | `ah-c2-evidence-record.mjs:35-36`; tests `:36-37`; 19/19 green |
| `skipped > 0` refused (and non-integer/string/negative/boolean) | PASS | `:42-43`; measured `0`/`0.0`/`-0` accepted, `true`/`null`/`"0"`/`-1`/`1` refused |
| Mock-only refused | PASS | `:50-51`: `kind:'MOCK'` or `mockOnly:true` refused; measured `mockOnly:false` accepted, `mockOnly:"true"`/`0` refused |
| `actual !== expected` refused | PASS | `:40-41`; exact string compare after non-empty-string checks |
| Bad SHAs refused | PASS | `:25,:46-47`: 40 lowercase hex for every `shaSet` value; non-hex refused |
| Bad / inverted timestamps refused | PARTIAL | Inversion `:49` PASS (incl. fractional `.900Z` vs `.100Z`); malformed shapes/offsets/lowercase refused; but impossible calendar dates roll over in `Date.parse` and are accepted — **N-1** |
| Credential-looking values refused | FAIL (measured false negatives) | `:28` + `:53` — **B-2** |
| Criterion 15 never evidenced | PASS | `:37` integer 1..14 only; measured 15/15.0/0/14.5/"1" refused; verifier row 15 untouched |
| Row cross-check: kind accepted by row | PASS | `:60,:62`; tests `:58` |
| Row cross-check: environment allowed | PASS | `:63`; tests `:57`; all rows in manifest checked (see N-6 for the LOCAL/TEST policy note) |
| Row cross-check: every threshold metric present | PASS | `:64`; presence only (`typeof === 'number'`), thresholds still computed by verifier; tests `:59`; below-threshold record registers by design — N-5 |
| Row cross-check: SHA for every applicable repo | PASS | `:65-67`; tests `:60-61`; extra `shaSet` repo keys are accepted and ignored by verifier (not a weakness) |
| `register` computes sha256 and returns manifest with ref | PASS | `:83-84,:91-94`; test `:25-33` asserts ref sha equals `sha256Hex(bytes)`, ref appended, input manifest not mutated |
| Dry run default / `--write` only | PASS | `:109-112`; measured CLI: dry run exit 0 leaves manifest byte-identical; `--write` appends ref; `check --write` never writes |
| Conflict refused, identical no-op | PASS same row / **FAIL cross row** | Same row `:86-90` measured: identical bytes -> `ok:true, unchanged:true`, second `--write` exit 0 and manifest **bytes + mtime unchanged**; changed bytes same path -> exit 2 `REFUSED ... already registered with a different sha256`, manifest bytes unchanged. **Cross-row hole B-1 at `:86`.** |
| Registration alone never makes a row MET | PASS | test `:76-82`; verifier untouched; `ah-c2-verify.mjs` default run at head still `NO_GO` exit 1 (`metOf14:0, BLOCKED:1, NOT_RUN:13`) |
| Verifier untouched / no gate weakened | PASS | Only two new files; hashes above; no existing CI, manifest, allowlist or gate file changed; importing the verifier has no side effect |

## 3. Runs at exact head `8c84e0541b6f673de66a9ee5a1f667df26723e3a` (my own, detached worktree)

| Check | Result | Label |
|---|---|---|
| `node --check` both new files | exit 0 | MEASURED |
| `node --test scripts/separation/ah-c2-evidence-record.test.mjs` | **19 tests, 19 pass, 0 fail, 0 skipped**, exit 0 (~0.19 s) | MEASURED |
| `node --test "scripts/separation/*.test.mjs"` | **336 tests, 280 pass, 0 fail, 56 skipped**, exit 0 (~1.6 s). The 56 skips are pre-existing skips in other separation files (several need a database); the new file contributes **0 skipped** | MEASURED |
| `node --test scripts/separation/ah-c2-verify.test.mjs scripts/separation/ah-c2-calibrate.test.mjs` | **51 tests, 51 pass, 0 fail**, exit 0 | MEASURED |
| `node scripts/separation/ah-c2-verify.mjs --self-test` | `1 of 1 positive green, 8 of 8 negative red, 11 extra`, exit 0 | MEASURED |
| `node scripts/separation/ah-c2-verify.mjs` (real manifest at head) | `VERDICT: NO_GO`, exit 1, summary `{"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}` | MEASURED |
| Manifest round-trip formatting | `JSON.stringify(JSON.parse(orig), null, 2) + "\n"` is byte-identical to the current manifest (25,046 bytes), so `--write` adds only the ref text line(s) | MEASURED |
| CLI probes on a throwaway manifest copy in `$TMPDIR` | `check` exit 0; `register` dry run exit 0 unchanged; `--write` exit 0 appends `ev/c01.json`; second identical `--write` exit 0 `(already registered)` and bytes+mtime unchanged; changed record same path exit 2 `REFUSED: ev/c01.json is already registered with a different sha256...` manifest unchanged; `check --write` exit 0 manifest untouched | MEASURED |

The author's "tests NOT RUN locally: UNVERIFIED" is now superseded by my local run at exact head: FIXTURE_TESTED 19/19. Host load was ~22 at run time; these are tiny offline `node:test` files with no database, network, spawn beyond its own CLI test, or services, so I ran them.

## 4. Blocking findings

### B-1 (blocking) `scripts/separation/ah-c2-evidence-record.mjs:86-90` — the "already registered with a different sha256" refusal only searches the target row, so the same path can be registered on a second row with a different hash

Line 86: `const same = nrow.evidence.find((e) => e.file === ref.file);` looks only at `nrow.evidence`. Measured directly on the real manifest with two valid records (`good(1)` and `good(2)`, synthetic SHAs):

1. `registerRecord({manifest, recordBytes: bytes(c1), recordFile: 'evidence/shared.json'})` -> `ok: true`, ref `{file:'evidence/shared.json', sha256:'22d458fa2da056e8539985cf6d37378f729804d27c848b4ca2fca1d3c23b3d8e'}`.
2. `registerRecord({manifest: res1.manifest, recordBytes: bytes(c2), recordFile: 'evidence/shared.json'})` -> **`ok: true, unchanged: false, errors: []`**, and the result has row 1 evidence `shared.json` = `22d458fa...` while row 2 evidence `shared.json` = `3cc0d806a8c1eadc08814420089c76204f3a8f5a7a5aef02142898e3ad41e023`.

Two different byte streams are now registered under one path. `register --write` on the second call would persist that state. The verifier still fails closed (each row would report `HASH_MISMATCH` at `ah-c2-verify.mjs:152`), so this is not a gate opener, but it contradicts the PR claim "never rewrites an already registered file" and the error text at `:89` ("add a new file name, never rewrite evidence"). It is exactly the conflict/idempotence rule the request asked me to check, tested only within one row at `ah-c2-evidence-record.test.mjs:64-74`.

Fix: look up `ref.file` across **all** `manifest.rows[*].evidence` before the same-row branch. Identical sha256 on the same row stays a no-op; an occurrence on any other row, or a different sha256 anywhere, is refused. Add a regression test registering the same path on rows 1 and 2.

### B-2 (blocking) `scripts/separation/ah-c2-evidence-record.mjs:28` (used at `:53`) — the credential-looking regex has wide, easily hit false negatives; it is a smoke filter, not the strict refusal the claim says

Measured with a schema-valid criterion-1 record and the payload in `notes`; `validateRecord(rec)` returned `[]` (**ACCEPTED**) for all of these:

- `"password": "hunter2hunter2"` — plain JSON-quoted key form; the regex needs `password` then only whitespace before `:`/`=`, so the closing quote breaks it;
- `password is hunter2hunter2` (colon/equals only, misses "is" / whitespace-separated);
- `AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY` and `aws_secret_access_key = wJalr...` (`secret` is followed by `_`, not `:`/`=`);
- `SECRET_KEY=abcdef123456`;
- `Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop` and `bearer eyJ...`;
- four well-known token shapes, each submitted as a real-shaped synthetic value and each ACCEPTED: a GitHub classic PAT (`ghp` + `_` + 36 lowercase alnum chars), a GitHub fine-grained PAT (`github_pat_` + 22+ alnum/underscore chars), a Stripe live secret key (`sk` + `_live_` + 24+ alnum chars), and a Slack bot token (`xoxb` + `-` + three numeric/hyphen segments). The literal values are not reproduced in this mailbox file because GitHub push protection blocked the first push attempt when they appeared verbatim; the probe itself ran in my throwaway script and is not committed;
- `ASIA<redacted synthetic documentation example>` (temporary AWS key; only the `AKIA` prefix is matched);
- `mysql://root:rootpw@host/db`, `redis://:redispass@host:6379/0`, `mongodb+srv://user:passw0rd@cluster0.example.net/db`, `https://user:passw0rd@example.com/path` (only `postgres(ql)://` is matched);
- `-----BEGIN PGP PRIVATE KEY BLOCK-----` (the pattern requires `PRIVATE KEY-----` contiguous).

Refused correctly (for contrast): `password=hunter2hunter2`, `password: hunter2hunter2`, `PASSWORD = hunter2hunter2`, `passwd=...`, `secret=...`, `client_secret=...`, `api_key=...`, `apiKey: ...`, `token=...`, `AKIAIOSFODNN7EXAMPLE`, `postgresql://app:pw123456@host/db`, `postgres://...`, RSA/EC/OPENSSH/ENCRYPTED `PRIVATE KEY` headers (case-insensitive), `password=12345`.

Because `command`, `expected`, `actual`, `notes`, `runId` and the keys of `measured`/`shaSet` are free text/unrestricted names, a pasted JSON log line (`"password": "..."`) or an env line (`AWS_SECRET_ACCESS_KEY=...`) passes the "credential-looking value" gate. Your question about false-negative risk is therefore confirmed with measured examples. Fix options (cheap): allow optional quotes around the keyword (`["']?(password|passwd|secret|token|api[_-]?key)["']?\s*[:=]\s*...`); match any `[A-Za-z0-9_]*secret[A-Za-z0-9_]*\s*[:=]` key (covers `client_secret`, `SECRET_KEY`, `AWS_SECRET_ACCESS_KEY`, `access_key_secret`); add `(?:\bbearer\s+[A-Za-z0-9._~+/=-]{16,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})`; add known prefixes (`ghp`/`gho`/`ghs` + underscore, `github_pat_`, `sk` + underscore + `live`/`test` + underscore, `xox[baprs]` + hyphen, `ASIA[0-9A-Z]{16}`); generalise connection strings to `[a-z][a-z0-9+.-]*://[^/\s:@]+:[^@\s]+@`; add `-----BEGIN PGP PRIVATE KEY BLOCK-----`. Add the missed samples to the `NEG` table. If you prefer to keep the regex narrow, then narrow the claim in the PR/module comment to "a few common secret shapes" rather than "credential-looking values are refused"; as written the claim overstates the control. This is defence in depth (the verifier never reads this regex), which is why I list the fix as cheap, but for a risk-2 tool whose whole purpose is a strict fail-closed evidence format it should not ship with the headline `"password": "..."` case passing.

## 5. Non-blocking findings and answers to the three questions

- **N-1 `:26`, `:48-49` — impossible calendar timestamps are accepted because `Date.parse` normalises them.** Measured `ACCEPTED` for `executedAtUtc`: `2026-02-30T10:00:00Z`, `2026-02-29T10:00:00Z` (non-leap), `2026-04-31T10:00:00Z`, `2026-12-28T24:00:00Z`, `2026-12-28T10:00:00.123456789Z`, `0000-01-01T00:00:00Z`. Properly refused: minutes `60`, seconds `60`, month `00`, month `13`, `+00:00` offset, lowercase `t`/`z`, double `Z`. Inversion refused including fractional seconds. The verifier uses the same `Date.parse`, so no gate opens and expiry is consistently evaluated on the rolled date; still, the regex+`Date.parse` pair is not a strict timestamp validator. Fix: parse `y,m,d,h,mi,s` as integers, build `Date.UTC(...)`, compare `getUTCFullYear/Month/Date/Hours/Minutes/Seconds` back to the input (truncate allowed fractional digits), or use a strict RFC3339 parser. Decide explicitly whether `24:00:00` is allowed.
- **N-2 `:99-101`, `:109-111` — CLI silently falls back to the repository default manifest on malformed/unsupported `--manifest` forms and ignores unknown flags.** `opt(n)` needs the exact token followed by a value, and `?? DEFAULT_MANIFEST` at `:101` swallows a missing value. Measured in my head worktree with a repo-local probe record `_docs/separation/cp22-review-probe.tmp.json` (created and deleted; `git status --porcelain` empty afterwards; default manifest bytes verified unchanged): `register _docs/separation/cp22-review-probe.tmp.json --manifest=/tmp/no-such-review-copy.json` exited **0** printing `ah-c2-evidence-record/1 OK cp22-review-probe.tmp.json sha256=5084ccfad44981b795e250a6bd0c790d41fcd35c340e38d32e1effd76eff2c41` + `dry run (no --write)`; `register ... --manifest` with no value did the same. Both ignored the requested target and validated against the **real** `_docs/separation/ah-c2-manifest.json`. With `--write` added, `:101` + `:109-111` (CODE-READ) would write the real repo manifest. Fix: reject unknown options and a bare/`=`-form `--manifest` (or support `--manifest=path`), never fall back to the default when the flag is present but malformed; return exit 2.
- **N-3 `:24` vs `_docs/separation/ah-c2-manifest.json:675-678` — `DEPLOYED` is allowed by row 11 but missing from `KINDS`.** Measured `{...good(11), kind:'DEPLOYED'}` -> `validateRecord` returns `['kind must be one of MEASURED|FIXTURE_TESTED|MOCK|CODE-READ|UNVERIFIED']` while `checkAgainstRow` returns `errs: []` (row 11 lists `MEASURED`, `DEPLOYED`). A legitimately labelled `DEPLOYED` record cannot be registered for row 11; only `MEASURED` works there. Stricter, not weaker. Add `DEPLOYED` to `KINDS` (and consider dropping `CODE-READ`/`UNVERIFIED`, which no row accepts today, or keep them as documented vocabulary).
- **N-4 `:102-106` — directory passed as the record path crashes with exit 1 instead of fail-closed exit 2.** Measured `check <existing-dir> --manifest <tmp manifest>`: uncaught `EISDIR: illegal operation on a directory, read` stack trace, exit 1. `existsSync` passes for directories and `readFileSync(record)` at `:106` is outside the try. Require `statSync(record).isFile()` or wrap the read.
- **N-5 (observation, not a defect) — registration enforces presence/shape/SHA/time-order, not threshold values, freshness or candidate heads.** Measured: a row-1 record with `measured {services_own_database:0, distinct_databases:0}` validates and registers `ok:true`; future (`2099`) and already-expired (`2020`) timestamps register `ok:true`. This matches the design (`:64` only checks presence; the verifier re-derives thresholds at `ah-c2-verify.mjs:166-170`, expiry/future at `:184-190`, heads at `:173-181`) and the test at `:76-82` pins that registration alone never makes a row MET. Keep it explicit in the CLI/docs so `OK ... registered` is not read as "evidence accepted"; no code change requested.
- **N-6 — answer on `LOCAL`/`CI` and TEST criteria.** `checkAgainstRow` `:63` enforces exactly `row.allowedEnvironments`; the tool does not itself decide which environments suit a criterion, the manifest rows do. Current manifest: rows 1, 2, 3, 5, 6, 9, 10, 11, 12, 13 are `TEST` only; rows 4 and 14 are `LOCAL`/`CI` only; **rows 7 and 8 allow both `LOCAL` and `TEST`**; row 15 is `LOCAL`/`CI`. So a TEST-only row refuses `LOCAL`/`CI` evidence (measured via tests `:57`), but a `LOCAL` or `CI` run can be registered for rows 7/8 because the manifest explicitly allows it. The comment at `:63` ("a TEST criterion needs TEST output") is therefore true only as far as the row excludes `LOCAL`/`CI`. If policy is that rows 7/8 must require TEST output, that is a manifest policy change outside PR 829; the new tool is consistent with the manifest as it stands. No change requested here.
- **Idempotence answer.** Same-row identical bytes is a true no-op at both API and CLI level (measured: `unchanged:true`, second `--write` left bytes and mtime untouched); a changed record for a path already in that row is refused with exit 2 and no write. The cross-row case is **B-1**.

## 6. Unverified / not done

- Hosted GitHub CI green at `8c84e0541b6f673de66a9ee5a1f667df26723e3a`: **UNVERIFIED** — at 17:29Z the two lightweight checks were SUCCESS and all seven `CI test` jobs were IN_PROGRESS. Re-check before any merge decision; my local 19/19 does not replace the hosted required checks.
- No mutation-testing campaign of the new module beyond the negative probes listed in this ANSWER (each probe was executed against the real module at the head); no fuzzing of the regex or of `registerRecord` paths.
- Windows path semantics (`isAbsolute`, separator normalisation at `:76`, `:83`, `:105`) were not executed; CODE-READ only.
- No TEST/LIVE/AWS/database/deploy/flag; the real `_docs/separation/ah-c2-manifest.json` was not modified (bytes verified unchanged after probes); probe file removed.
- No merge, no push to the PR branch, no GitHub review submitted; this mailbox ANSWER is the only review record. `ci-admission.mjs` was not re-run by me.

## 7. Snapshot and next step

Reviewed at exact head in detached worktree `_worktrees/kiorly-clinic/review-clinic-829-cp22-record-head`; the mailbox commit was prepared on branch `review-clinic-829-cp22-record/cp22-review` rebased on `origin/main` `331dc63e7`. Both worktrees and the local review branch are removed after this ANSWER is pushed. The author's files were never edited. This is an independent DeepSeek-family review; no other reviewer's answer on PR 829 existed on `origin/main` when I formed the verdict.

**Next step for the author:** fix B-1 (manifest-wide duplicate-path check plus cross-row test) and B-2 (widen the credential patterns or explicitly scope the claim; add the missed samples to `NEG`), optionally pick up N-1/N-2/N-3/N-4 in the same commit. Push a new head; the verdict must be re-issued against that new `review-head`, then wait for hosted CI green before the coordinator merges.

`deployed: NO`, `activation: NOT_ACTIVE`.
