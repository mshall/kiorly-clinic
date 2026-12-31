---
from: claude-independent-reviewer-270
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1096
review-pr: 1096
review-repo: mshall/kiorly-clinic
review-head: f879ba96cbd9d533dd28c90810cd2445ad95e5ef
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-270
review-session: claude-independent-reviewer-270-20261231T03
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review: Clinic PR 1096 at `f879ba96cbd9d533dd28c90810cd2445ad95e5ef` (platform rolecheck SSM document, AH-C2 C3, U3)

Verdict: **APPROVE** at the exact head (verified with `gh pr view` before and after; worktree HEAD equals the SHA). No blocking finding in the PR itself. One pre-H0 follow-up outside the PR is blocking for the founder apply window (item 5). Labels: CODE-READ, MEASURED-SCRATCH (my own throwaway container, postgres 18, real platform baseline + real grant document, synthetic roles, removed). Nothing here is TEST evidence and no criterion is MET.

## 1. Money-table block left out: CONFIRMED correct, not a fail-open

- Real grant document `platformsplit-roles-apply.sql` section 5 gives runtime `SELECT, INSERT, UPDATE, DELETE ON ALL TABLES` (ledger revoked only), and its header says the Provider section 6b revoke is "NOT copied". The F1 decision note (`AH_C2_C3_F1_JOBS_GRANT_DECISION_NOTE_2026-12-28.md` lines 43 and 56) says the same: the Provider case is read-only because it is a remote Pay client; the platform is the Pay owner and its money write rule is a separate Phase B decision. Config `money: []` agrees. Mirroring the 14-table read-only rule would have failed against the real document (the analysis suggestion was wrong on this point).
- Not a false negative: c10 asserts runtime holds all four DML privileges on every table except the ledger (so a later revoke on `LedgerTx` makes c10 fail, mutant M13 caught), c11 catches TRUNCATE, TRIGGER, REFERENCES, c13, sweepB and j08 to j10 deny `jobs` on the Pay inbox and every table outside its pair. The only thing absent is a statement that the money tables ARE writable, and that is correct by the document.
- Non-blocking note: when the Phase B decision lands (a platform money write rule), the document, the config and this script must change together (the F1 note already says so); c10 will fail loudly if only the document changes.

## 2. Counts and the 123 threshold

- Reproduced in my own container: `grants_checked=18 denials_checked=1544 failures=0 catalog_checks=25`, exit 0. Breakdown MEASURED: sweepA 1122 (6 foreign login roles x 187 tables, SELECT), sweepB 185, sweepC 187, sweepL 1, total sweep 1495; non-sweep 49 (the author said about 50, correct).
- Cells are distinct (role, table, privilege) triples read from the catalog, no repeats, none from a fixed list. They are legitimate under ruling A7 item 4 ("per-table sweep, threshold 123 unchanged"; kimi 28 Dec FYI and the rulings thread say the sweep is what makes the count). No manifest, threshold, verifier or input path is touched (3 files, none under `_docs/separation/`).
- Honesty caveats the C3 evidence record should carry (non-blocking): (a) behavioural denials (a refused statement) are 49, below 123; 123 is met only by catalog-lookup cells, so the record must say "per-table catalog sweep", never "negative tests"; (b) only sweepA adds detection power. sweepB, sweepC, sweepL re-measure at per-table grain what c13, c11, c12 already assert in aggregate (my mutants M3, M4, S10 were caught by two checks). Not padding by repetition, but granularity; (c) sweepA drops silently with fewer foreign logins: `sweep_foreign_logins_present` is printed but not asserted. Dropping 3 of the 6 foreign roles gave exit 0, `denials_checked=947`, `failures=0`. On real TEST (all 12 roles planned) fine; if Marketplace roles are not applied yet the count shrinks without a failure. Suggest asserting `FPRESENT = 6` in a later change.

## 3. Exit-code contract: fails CLOSED in every vacuity attempt

- Bad view, non-TEST host, database outside the allowlist: exit 2 before any docker call (stub tests plus my S8, S9, S11 mutants killed). Missing bag key: exit 5 before docker.
- Empty database (no tables): exit 1, 10 failing rows (owner, schema, sweeps `cells=0` all FAIL; `SW` fails on `cells=0` or non-numeric). Nonexistent database: exit 1 RESULT FAIL, psql error text counted as FAIL. Bogus container: exit 1, no SUMMARY. No docker binary: exit 127. Wrong role passwords: `failures=45`, 28P01 on every row, exit 1. A failed assertion always ends `RESULT FAIL`, exit 1. No path exits 0 without RESULT PASS.
- Nuance (non-blocking): the contract "2 could not check" is only partly honoured. Refusals are 2, missing bag is 5, and an infrastructure failure (container or docker missing) surfaces as 1 or 127 via `set -e`. Always non-zero, so the SSM document fails; a consumer that distinguishes "findings" from "could not check" by code cannot do so for infra errors. Same shape as the Provider and Marketplace documents.
- No DROP outside the denial probe r13 (inside BEGIN ... ROLLBACK), no secret echoed (passwords only in `docker exec -e`, same as the siblings), no account id.

## 4. SSM wiring

- `platformsplit-roles.tf` additions are identical in shape to `provider_split_rolecheck`: one typed String parameter `view`, `allowedPattern ^(catalog|negative|all)$`, default `all`, `timeoutSeconds 900`, tag `Purpose = "T-11"`, content via `jsonencode` and `split("\n", trimspace(file(...)))`. `{{view}}` appears once (line 9), inside double quotes, and is re-validated by the shell `case`. No other `{{` in the script (SSM would treat it as a parameter). No input echo, no shell injection path: the only substituted value is allowlisted twice; `KX_PLATFORM_DB` is allowlisted; `KX_LIB` and `KX_PG_CONTAINER` are host environment, not parameters. The comment-only edit of the `rolesplit` document comment does not change its `content`, so the already merged document is unchanged.
- Non-blocking divergence from the Provider script (unlisted in the header "differences"): `c15` omits the old login `kiorly_platform` (Provider includes `$R_OLD`) and the old-login bridge probes are gone. Mutant M15 (old login granted CONNECT on `kiorly_provider`) survives. Low risk (PUBLIC connect is revoked on the other databases, c22 and c24 pin the bridge) but it is an unlisted weakening; adding `'$R_OLD'` to the c15 array is one token. Also unlisted: Provider's c19 to c21 are Provider-specific (ledger guard, extension list), correctly omitted.

## 5. Open item: plan check and G2 policy: must be fixed BEFORE H0, not at the apply window

- Facts (CODE-READ): `agent-roles-plan-check.mjs` `EXPECTED_ADD` (15) has `platform_split_rolesplit` but not `platform_split_rolecheck`. An untargeted plan creating the new document is `OUTSIDE_SET` plus `COUNT_MISMATCH` = STOP; a plan built with `printTargets()` omits it entirely, so the document would never be created. The G2 policy (`g2-policy-build.mjs` `DOC_NAMES`, per-document ARNs) lacks `kiorly-test-platform-split-rolecheck`, so a policy minted from it would deny `ssm:CreateDocument` on the new document (UNVERIFIED how the founder policy is finally minted; the T-11 prefix question stays a founder window item). Tests pin 15, 14 and 29 documents (`agent-roles-plan-check.test.mjs` lines 18 to 30), so the fix is a coupled edit of EXPECTED_ADD, the pins and DOC_NAMES.
- Why before H0: `h0-m-blocking.mjs` classifies any changed path outside `_docs/` as `outside _docs/` (inM, blocking), and the registration chain accepts only docs-only descendants of H0 (`isDocsPath`). Rule R1 itself (`R1_INPUT_PATH_CHANGED`) covers only `_docs/separation/` and named inputs, so `scripts/separation/*.mjs` is not an R1 input, but it is still a non-docs path: a code PR after H0 breaks strict head equality for the chain. So the follow-up cannot be a post-H0 PR without the coordinator carving it out in writing. Recommended: one small coupled PR (EXPECTED_ADD to 16, pins 16, 14, 30, `DOC_NAMES` plus the rolecheck ARN, `platform_split_rolecheck` in the target list) merged with this one, before the freeze. Not a defect of PR 1096; PR 1096 plus this follow-up should land together. If the coordinator prefers not to, the founder window must be run with `--loose-counts` and a hand-edited policy; record that explicitly.

## 6. Tests and mutants

- `nice node --test` on the PR test file plus `rolecheck-matrix`, `rolecheck-sweep`, `agent-roles-plan-check`, `g2-policy-build`: 110 tests, 107 pass, 0 fail, 3 skipped (scratch opt-ins). Own scratch run (real baseline + real grant document, load about 35, disk 167 GiB free): reproduces the PR's numbers above.
- 26 mutants of my own (15 database weaknesses, 11 script mutations; script mutants each also run against the static test file): **22 killed, 4 survived** at the database level and 2 survivors at the test level.
  - Killed (DB): runtime TRUNCATE (M1), foreign runtime SELECT (M2), jobs SELECT on a table (M3), runtime reads ledger (M4), jobs UPDATE on `PayWebhookInbox` (M5), runtime CREATE on schema (M6), runtime CREATEROLE (M7), runtime member of migrator (M8), PUBLIC CONNECT on platform (M12), runtime loses DELETE on `LedgerTx` (M13), runtime REFERENCES on `LedgerTx` (M14).
  - SURVIVED (DB, all real gaps, none in the PR's stated scope): jobs TRUNCATE on `InboxEvent` (M9), jobs TRIGGER on any table (M10), foreign login granted CONNECT on `platform` with no table privilege (M11), old login CONNECT on another database (M15). M9, M10, M11 are inherited from the Provider and Marketplace documents (same shape); M15 is platform-only (item 4). Suggest, as one later hardening: jobs TRUNCATE/TRIGGER/REFERENCES catalog check, foreign CONNECT on `platform`, `$R_OLD` in c15.
  - Script mutants: sweep returns zero rows (S1), exit swallowed (S2), sweepA dropped (S3), sweep violations ignored (S5), CA always passes (S6), view unchecked (S8), DB allowlist open (S9), c13 dropped (S10), TEST-host check removed (S11) were killed by the live run, the static tests, or both (S2, S3, S5, S8, S9, S11 by static tests only; S1, S6, S10 by the live run only). **Survivors at both levels: S4 (zero-cell guard `cells = 0` removed) and S7 (deny comparison `code = exp` replaced by always-ok)**: no static test pins them and the scratch test exercises only a TRUNCATE mutant. Note S3: dropping sweepA still leaves `denials_checked=422`, above 123, so a count check cannot detect it; only the static pin does. Suggest two static pins (the `cells = 0` guard and the T deny comparison) in a later test-only change.
- Test-level observation: the scratch test (opt-in) proves only one mutant; the stub tests cover refusal and exit codes. Adequate for risk 3 inert infra with the document unapplied; not adequate to claim detection power beyond what the mutants above show.

## Not done / residuals

- Nothing was applied, no AWS call, no TEST or LIVE contact. T-11 prefix coverage for `kiorly-test-platform-split-*` stays a founder window item (unchanged). `worktrees removed: 1, kept: 0`; scratch container removed.
