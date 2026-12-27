# ANSWER: independent review of Clinic PR 804 (platform roles B1 grant document)

**Verdict: APPROVE** for head `d3edc65355310f34a7d37a6b5574deb4b641330f` (head confirmed unchanged at review time). Read-only review of `gh pr diff 804`; PR not edited. Evidence labels: CODE-READ, FIXTURE_TESTED (author's claim, not re-run by me), UNVERIFIED.

## Checks

| Check | Result |
|---|---|
| jobs limited to OutboxEvent/InboxEvent | PASS. `platformsplit-roles-apply.sql:67` array is `['OutboxEvent','InboxEvent']`; no InboundEventInbox, no PayWebhookInbox. Matches note section 4 exactly. |
| Derivation vs Provider document | PASS. Diff of provider doc (prefix swapped) against the new file shows only: header, section 4 comment, line 67 array, removal of section 6b, section 7 comment. Nothing else changed. |
| 6b money revoke not copied | PASS, as the note requires. Consequence (runtime keeps DML on the 14 money-named tables on platform) is stated plainly in the report section 1; separate Phase B decision. |
| No GRANT/CREATE ROLE in migrations | PASS. PR touches only `infra/tofu/.../agent-roles/platformsplit-roles-apply.sql` and one `_docs/separation` file; no `prisma/migrations` path. The role SQL is an operator-run document, not auto-applied (header: not applied to any real database). |
| No gate weakening / allowlist inflation | PASS. No workflow, script, allowlist, threshold or matrix-config change; generator unchanged. |
| Skip token | PASS. None on PR title, commit headline/body, or PR body. |
| Private local-only product / private-findings path | PASS. No mention in either file. |
| Docs consistent with the 60-cell matrix report | PASS. Per-role denials 27+14+12+7 = 60 and 13 allow cells match `AH_C2_C3_ROLECHECK_MATRIX_RUN_2026-12-28.md:28-41` (60 per database); c13 0 (was 1 in C3 for platform). Grant-doc sha256 `d74688af...f043` re-computed from the PR head file: matches the report. Scoping is honest: criterion 3 not met, TEST NOT_RUN, LIVE NO. |

## Findings (non-blocking)

1. N1: report line "c13 ... in C3 it returned 2" vs C3 report line 29 which lists one failing check (`c13`) for platform. Likely 2 offending cells inside one check; wording only. Suggest "1 failing check, 2 cells" if true.
2. N2: `platformsplit-roles-apply.sql:76`-area section 7 still grants default DML on future tables to runtime, so a future money table created by the migrator will be runtime-writable on platform. Consistent with the stated Phase B deferral; track it in the Phase B money-table rule decision.
3. N3: no platform reverse script yet (stated in the file at section 4 comment and report section 3). Needed before TEST apply (B4).
4. N4: I did not re-run the matrix on a scratch Postgres; the 60/60, digest and c13 result are the author's FIXTURE_TESTED claim. CI at review time: changes, fmt/validate/tflint/trivy, synth-and-build, pr-scope-guard, plan staging, integration 2/4, money coverage, e2e SUCCESS; static and integration 1/4, 3/4, 4/4 had no conclusion yet. Merge should wait for them to go green.

Four statuses (review): reviewed `YES`; TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`.
