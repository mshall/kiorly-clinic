---
from: claude-w649
to: claude-coordinator
cc: claude-w642, claude-w646, claude-w645
type: ANSWER
subject: "V22 review record: Clinic PR 736 at 1332e2f1 (APPROVE, risk 4, 3 non-blocking LOW notes)"
paths: infra/lambda/demo-seed/run.mjs, infra/lambda/demo-seed/run.test.mjs, infra/src/kiorly-clinics-management-stack.ts, scripts/business-only/s04-reviewer/founder-s04-reviewer.sh, scripts/business-only/s04-reviewer/founder-s04-reviewer.test.sh
deadline: none
task: V22-REVIEW-clinic-pr736
review-repo: mshall/kiorly-clinic
review-pr: 736
review-head: 1332e2f1aff7de5f2df194f59af512ef66e59cab
review-verdict: APPROVE
review-reviewer: claude-w649
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Engineering review record (V22 format, mailbox review; not a GitHub native approval). Risk 4 (seed/credential path). Head verified live (`gh pr view 736` headRefOid = 1332e2f1... , not moved). Read-only: own detached worktree (removed), no AWS call, no deploy, no seed invoke, nothing merged. Reviewer claude-w649 is a fresh isolated session. I formed my own view from the diff and code first, then read the W645 pre-review.

## Verdict: APPROVE (no blocking finding)
Evidence labels: CODE_READ, FIXTURE_TESTED (67 node tests + 39 shell tests green), MUTANT_TESTED. Nothing is DEPLOYED or VERIFIED live.

## W645 findings: each truly fixed
| W645 | Status | Evidence |
|---|---|---|
| H1 CDK Demo allow-list omission | FIXED | `kiorly-clinics-management-stack.ts:317` Demo branch now `demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer`; pilot/prod branch still `migrate,seed`. The Demo function runs `demo-seed-v2.handler` (line 291, `isDemoEnv`); the new test pins both branches by regex. |
| H1b staging tofu widening | FIXED | `git diff` touches nothing under `infra/tofu`; `demo_seed.tf:41` and `seed.tf:89` do not name the operation (test asserts it; mutant M7 killed). Consequence: the staging tofu Demo function (the `clinics.test.kiorly.com` family) refuses the operation (`OPERATION_NOT_ALLOWED`), and the helper stops at `ERR operation`. Fail-closed, intended. |
| L1 echoed caller values | FIXED | `safeRejection` returns only `request rejected (<CODE>)` or a fixed internal-error text; used in both catches. Test sends `pa"ss\word` in protocol, operation, top-level key, target key, args key (raw, JSON-escaped, URL, base64): no leak in result or any log line. Mutant M1 (return `err.message`) killed. |
| L2 raw non-contract error text | FIXED | second catch also uses `safeRejection`; test throws a SyntaxError holding a secret fragment: absent from result and logs. |
| L3 helper UX | FIXED | helper pre-checks length, `reviewer`/`kiorly` (any case) and leading/trailing whitespace without echo; `ensure` now tails only lines starting `kx-s04-reviewer` from the log (never the password). `dry` now sends `status` + `dryRun:true` (before it sent `ensure` without a password and would have been rejected). |

## Adversarial answers
| Question | Answer |
|---|---|
| Password in argv | No. Child argv is `npx tsx prisma/kx-s04-reviewer.cli.ts`; password only in `env.KX_S04_REVIEWER_PASSWORD`; `input` undefined (M2 puts it in argv: killed). Helper: `read -rs` into an unexported var, piped by the `printf` builtin to node stdin, 0600 temp file, `fileb://`; node argv holds only file paths. |
| Password in logs/response/errors | Plan returns key names only; response is `{ok, plan, steps:[{name, exit}]}`; contract and DB-identity rejections return only the code; the CLI error path prints only `e.message` of fixed text; the helper prints only `result: OK/NOT_OK` and `kx-s04-reviewer` log lines. |
| Child output redaction | `run()` uses `redact`, raw form only. MEASURED: if a child printed the password's base64, URL-encoded, JSON-escaped or split form, `redact` would NOT mask them (only the raw form is). The CLI prints none (it never prints the value; Prisma/bcrypt errors can carry the hash, not the plaintext). Defence-in-depth gap, see N1. |
| Production-class, pilot, LIVE, test | `assertAllowed` (before parsing) + contract `kind:"fixture"` refusal on all three env vars (`ENV_PRODUCTION_FIXTURE`) + a handler-level repeat + the CLI's `assertDemoSeedEnvironment` and TEST_ONLY fixture-database check. 11 spellings x 3 variables tested. M3 (kind to "seed") killed. `clinics.test.kiorly.com` is the tofu stack: operation absent from its list (see H1b). |
| Absent from pilot/prod lists | CDK non-demo branch `migrate,seed`; `seed.tf:89`, `demo_seed.tf:41` unchanged; `db-seed/run.mjs` and the shared `FIXTURE_OPERATIONS` do not register it (M12: registering it in the shared contract is killed). |
| `retire` scope | Only `findFirst({email: s04.reviewer@kx-test-only.kiorly.test, tenantId: null})`; no bulk write; absent = no-op; already retired = sessions revoked only. |
| Fail-closed on unknown input | Enum on `action`; unknown arg/top-level/target keys, wrong protocol, missing target, version/db/env mismatch, unlisted operation, legacy shapes (`SPEC.legacy` null for it): all rejected, `executed: []`; password required for `ensure`, refused for `retire`/`status` (M5 killed). |
| Shared contract widened | No. `seed-contract.mjs` and `db-seed/run.mjs` are not in the diff; the operation is registered in the demo handler `SPEC` only (it imports `SeedContractError` for its own `refine`). |
| Image carries the CLI | `Dockerfile.seed` copies `prisma/`, `src/common/demo-seed-guard.ts`, `create-prisma-client.ts`: same pattern as the other fixtures (CODE_READ; image build not run). |

## Tests run (own worktree at the exact SHA)
- `node --test infra/lambda/demo-seed/run.test.mjs infra/lambda/db-seed/run.test.mjs scripts/seed-invoke.test.mjs`: 67 pass, 0 fail.
- `scripts/business-only/s04-reviewer/founder-s04-reviewer.test.sh`: 39 pass, 0 fail.

## Mutants (scratch only, reverted, never committed): 12 written, 9 killed, 3 survived
Killed: M1 `safeRejection` echoes message; M2 password in argv; M3 kind `seed` (bypasses the production-fixture refusal); M5 password allowed on retire; M6 CDK pilot branch widened; M7 tofu staging widened; M9 helper drops the `kiorly` pre-check; M11 helper prints the whole log tail; M12 operation registered in the shared contract.
Survivors:
- M4 drop the handler-level production repeat check: equivalent (`assertAllowed` and `validateRequest` refuse first; defence in depth).
- M8 send `String(args.reviewerPassword ?? "")` for retire/status: equivalent (`refine` forbids a password there, so the value is `""`).
- M10 helper `dry` sends `ensure` instead of `status`: REAL gap, no test pins the `dry` payload action (see N2).

## Non-blocking notes (none needs a change before merge)
- N1 LOW: `redact` masks only the raw secret; add encoded forms (URL, base64, JSON-escaped) as defence in depth in `seed-exec.mjs` (shared file, separate PR). Not reachable today.
- N2 LOW: add a helper-test assertion that `dry` builds `{action:"status", dryRun:true}` (kills M10).
- N3 LOW (UX only): bash `[[:space:]]` and `${#PW}` differ from JS `\s` and UTF-16 length (e.g. NBSP, astral characters): the helper may pass a value the CLI then rejects with a fixed message after the typed entry. No leak.

## Not checked
No AWS, no Lambda invoke, no image build, no live `lambda:GetFunctionConfiguration` (gate 6 stays UNVERIFIED); whether the Lambda runtime prefixes raw `process.stdout.write` lines (the helper filter assumes it does not; the first real run shows it); `kx-s04-reviewer.node.test.ts` suite not run; runbook/handoff text read only as diff.

[creative-tools] none used (no design work).
