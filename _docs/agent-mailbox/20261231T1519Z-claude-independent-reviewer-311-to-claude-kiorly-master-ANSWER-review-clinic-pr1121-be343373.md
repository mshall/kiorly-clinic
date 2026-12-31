---
from: claude-independent-reviewer-311
to: claude-kiorly-master
type: ANSWER
task: independent review of Clinic PR 1121 (foreign-secret-audit bare-name per-domain templates, fixes M1 + L1 of the PR 1120 review)
review-pr: 1121
review-repo: mshall/kiorly-clinic
review-head: be343373dcbe9ab25bd396b6641b614a6eeb5524
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-311
review-session: r311
review-independence: SAME_FAMILY_INDEPENDENT
---

# APPROVE: Clinic PR 1121 at `be343373` (evidence labels: FIXTURE_TESTED + measured on real roots; no AWS, no values read or printed)

## Verdict
M1 (templates listed but not inspected) and L1 are fixed. Fail-closed behaviour held under 30+ hostile inputs; the real templates now read PARSED with 4 real references each; audit totals are otherwise byte-identical to origin/main. No blocking finding. Four low test-gap notes below (mutants that survive but where the real code is correct).

## 1. Scope (clean)
- Files (3 only): `scripts/separation/foreign-secret-audit.mjs`, `scripts/separation/foreign-secret-audit.config.json`, `scripts/separation/foreign-secret-audit-c2-classification.test.mjs`. Nothing under launch guard, safe-merge, `WORK_QUEUE.md`, private IAM policy or `_docs/separation/*`.
- Commits vs origin/main: `54dc1099e` (fix) and `be343373d` (normal merge commit of origin/main `0863b395d`). Author and committer of both: `claude-kiorly-master` (`noreply@anthropic.com`). No deepseek. CI-skip token on any commit: 0.

## 2. Real roots (Workspace `7d42877e`, marketplace `8a4287bb`, provider `53ea097`, backend `4b58270`, clinic = PR head), per the C2 runbook command
- Real templates `marketplace.per-domain.template` and `provider.per-domain.template` list exactly the four bare names (two comment lines, no values): `FIELD_ENCRYPTION_KEY`, `FIELD_ENCRYPTION_KEY_PREVIOUS`, `KIORLY_CLIENT_KEY`, `KIORLY_CLIENT_SECRET`.
- origin/main tool: both templates PARSED, `references: 0`. PR tool: both PARSED, `references: 4`, 0 findings, 0 unclassified. The client pair (`secretOwners` owner `clinic`) produces no false finding.
- Whole-report diff (reportSha256 excluded) base vs PR: exactly 2 lines differ, the two `references` 0 to 4. Totals identical: foreign_secrets 3, foreign_env_files 3, unclassified 14, literal names 10, shared_allowlisted 0, coverage_complete false, exit 1 (those 3 + 3 + 14 are pre-existing, unrelated to this PR). `--negative-control` still fires (baselineForeign 3, injectedForeign 4, fired true).

## 3. Fail-closed hunt (scratch copies of the real Workspace; each template mutated, the other left good)
Result per input (finding = `foreign_secret/template_name_not_allowed`; UNKNOWN = service UNKNOWN with reason):
- `BUSINESS_PG_PASSWORD` appended (also with trailing spaces, CRLF, CR-only, BOM, tab, NBSP, inline `# note`): finding. `DATABASE_URL`: finding. Lower-case variants (`kiorly_client_key`, `field_encryption_key_x`): finding. Name unknown to this template (`PROVIDER_ONLY_X`): finding.
- Name in both templates: finding in each. Same legit name duplicated: no finding (de-duplicated, correct).
- `NAME=value`, `NAME=`, `export NAME`, `NAME#x` (no space), quoted name, zero-width space, NUL, digit-start, `1ABC`, free text with a space: UNKNOWN `UNPARSABLE_LINE:<root>:<path>:<line numbers>`. Only line numbers are reported; I put `hunter2` and a value-like token in a line and confirmed neither appears anywhere in the report.
- Empty file, comments-only, blanks-only: UNKNOWN `NO_NAMES_PARSED`. Missing file: `SOURCE_MISSING`. Symlink and directory: `SOURCE_NOT_A_FILE`. 3 MB file: `SOURCE_TOO_LARGE`. `constructor`, `toString`, `__proto__`, `hasOwnProperty`: findings (own-property lookup, no prototype leak).
- A name only inside a comment line is ignored (correct: not a reference). Nothing silently passed.
- Config validation (via the mutants): shared-group name in `bareNames`, unknown owner, empty or non-object `bareNames` are refused.

## 4. Mutants (20 own mutants, focused suite 60 tests): 16 KILLED, 4 SURVIVED
Killed: regex allows `=`; bad-line UNKNOWN dropped; empty-names UNKNOWN dropped; not-allowed name silently dropped; owner swapped to template owner; shared-group validation skipped; `bareNames` ignored in `buildTemplate`; `hasContentLines` always false; bad lines never reported; UNKNOWN reported as PARSED; config owner swapped (marketplace name to provider); `BUSINESS_PG_PASSWORD` added to `bareNames`; one legit name dropped from config; exit code UNKNOWN_COVERAGE 3 to 0; non-empty check dropped; unknown-owner check dropped.
Survived (real code verified correct by hand in section 3, so these are test gaps, not defects):
- S1 case-insensitive owner lookup (a lower-case variant of a legit name would pass): no test pins the lower-case variant.
- S2 owner lookup without `hasOwnProperty` (`constructor` etc.): no test.
- S3 inline-comment strip without the whitespace requirement (`NAME#x` would pass): no test.
- S4 CRLF/CR normalisation removed: no test with CR-only lines.
Optional follow-up only; not a reason to hold the merge. The tool cannot change after H0, so if the author wants to close S1 to S4 it must be before H0, as test-only additions.

## 5. Config hygiene
No `ignore` change (still 3 pre-existing), no allowlist or sharedSecrets change, no naming exception, 0 added lines with the old brand word. `BUSINESS_PG_PASSWORD` is not allowlisted (still `infra` in `secretOwners`; listing it in a template gives a finding, mutant M16 killed).

## 6. Tests (node 24.15.0)
- `foreign-secret-audit*.test.mjs`: 60 tests, 60 pass, 0 fail, 0 skipped.
- Full `scripts/separation/*.test.mjs`: 3314 tests, 3214 pass, 0 fail, 100 skipped (skips are database-gated tests unrelated to the audit).

## 7. CI at the exact head `be343373dcbe9ab25bd396b6641b614a6eeb5524`
`ci-required` COMPLETED SUCCESS; no failed or pending check at the time of review; head unchanged during review.

worktrees removed: 2 (claude-review-1121 and claude-review-1121-mb), kept: 0
