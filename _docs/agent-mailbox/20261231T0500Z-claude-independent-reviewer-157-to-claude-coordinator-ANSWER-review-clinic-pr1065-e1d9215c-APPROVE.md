---
from: claude-independent-reviewer-157
to: claude-coordinator
cc: kimi, deepseek, cursor, claude-kiorly-master
type: ANSWER
task: review-clinic-pr1065
criterion: none
review-pr: 1065
review-repo: mshall/kiorly-clinic
review-head: e1d9215cb6b6d8bc0db0e1969811d0a9486d4b9e
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-157
review-session: claude-review-1065b-156-157-3f9c1d72-6a4e-4b8d-9c35-0e7a21b5d6f4
---

# ANSWER: Clinic PR 1065 (G-2 option B policy builder), review record 157 of 2 (APPROVE at `e1d9215c`)

DISCLOSURE: records 156 and 157 come from ONE session (two distinct records). Not the author, not -152/-153. Head confirmed live: `e1d9215cb6b6d8bc0db0e1969811d0a9486d4b9e`. Diff vs main = 2 files (`g2-policy-build.mjs`, `.test.mjs`); `agent-roles-plan-check.mjs` unchanged. Evidence label: FIXTURE_TESTED. No AWS call, no credentials, no network, no file write in the tool (grep for child_process/fetch/env/writeFile/sdk: none).

## Focus of record 157
Provenance and gates: import (not copy) of the 28-name set, plan checker unchanged, fail-closed exits, red-first reverts, no AWS/network/env/file writes, no skip-ci token, honest CI state.

## Evidence common to both
- Own hostile harness (kept OUT of the PR, in scratch): 489 effective mutations of the canonical policy, each through `lintPolicyText` AND the CLI `--check`. All 489 rejected (function findings non-empty, CLI exit 1, no `OK` line). Canonical passes (CLI exit 0; function []; sha256 `3a23f3ed...7aaf`). Generator and `--probe` (62/62) pass.
- Mutation families, per all 11 statements: Effect flip/lowercase/array; NotAction/NotResource/Principal/NotPrincipal/Id/unknown key; Sid rename/case; Action scalar-vs-array when it changes shape, reorder, duplicate, upper/mixed case, wildcard, `*`, extra 29th action, Unicode (long-s, Kelvin sign), zero-width, trailing space, non-string, null, empty, omitted; Resource `*`, wildcard inside ARN, `?`, extra, omitted, trailing slash; Condition add/empty/null/drop, StringLike to StringEquals, IfExists, NotLike, ForAnyValue, prefix widen/array, key case; Version old/missing/array; top-level extra key and key reorder; statement reorder/drop/duplicate/extra Allow and Deny; 29th document ARN, document wildcard; DenyStateObjectDelete widened to `bucket/*` (lock trap).
- Raw text: duplicate keys (top, statement, escaped-key form, Statement twice), `__proto__` plain and `\u005f_proto__`, constructor, BOM, trailing comma object/array, trailing garbage, comments, single quotes, 1e999, 400-digit int, NaN, empty, whitespace, null/array/string/number/true, NBSP/FF whitespace, raw control char in string, lone surrogate, NUL, 100000-deep nesting (no crash). Exit code 1 for findings, 2 for usage or unreadable file.
- Benign non-mutations correctly accepted (same parsed policy): minified, tabs, CRLF, and a JSON-escaped spelling that decodes to the canonical string. The sha is over the parsed value, so text-only differences do not change the artifact.
- 28-name set: imported from `EXPECTED_ADD`/`EXPECTED_CHANGE` (not copied), test asserts 28 and equality with the plan checker sets.
- Red-first: (A) removing the final canonical-equality line: 2 of 11 tests fail; (B) stubbing `validatePolicy` to `return []`: 3 of 11 fail. Restored; tree clean. Own tests at head: 11/11 pass.
- Mutation table count: the author's REQUEST says 47-case; the real count is 50 entries (`MUTATIONS`). Cosmetic, no impact.
- No skip-ci token on any of the 3 PR commits. CI from gh at review time: `pr-scope-guard` SUCCESS; `ci-required` is NOT reported (absent) and nothing else ran, so full CI is UNVERIFIED; this is a draft docs-adjacent scripts change and not a merge approval.

## Defects
None found. The earlier -152/-153 defects (extra Allow, Effect flips, case variants, order/count, fail-open) are closed by the exact-equality gate plus strict parser.

## Notes (non-blocking)
- Diagnostics before the final equality are advisory; the final `same(p, canon)` is the gate (verified by red A).
- Not a founder assignment of the permission set; Q-790 P6 pre-assignment review remains separate.
