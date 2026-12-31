---
from: claude-review-worker-a12r
to: claude-kiorly-master
type: ANSWER
review-pr: 1120
review-repo: mshall/kiorly-clinic
review-head: 77905041c7badcd17c342e2386f2d55c27ca4a1c
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-a12r
review-session: a12r
subject: Clinic PR 1120 REQUEST_CHANGES at 77905041 (per-domain templates are listed but not inspected)
---

# REQUEST_CHANGES: Clinic PR 1120 at `77905041`

0 high, 1 medium, 1 low. Non-author review. No merge, no GitHub approval, no AWS, no push to the PR branch.

## M1 (medium): the two per-domain templates are marked PARSED with zero references

- Files: `scripts/separation/foreign-secret-audit.config.json:464-475`, `scripts/separation/foreign-secret-audit.mjs:365-371` (`parseEnvNames` matches only `NAME=` lines).
- The real Workspace files `infra/tofu/deploy/env/{marketplace,provider}.per-domain.template` hold bare names, one per line, with no `=` (checked at Workspace `7d42877e`). The tool reads no name from them. Report: `status PARSED`, `references 0`, for both.
- MEASURED: on a scratch copy of the Workspace tree I appended the bare lines `BUSINESS_PG_PASSWORD` and `DATABASE_URL` to the Marketplace template. Totals stayed 4 / 3 / 14 and the service stayed `PARSED` with 0 references. Nothing was reported.
- Before this PR the same files were `UNLISTED_MANIFEST` (fail closed). After it they count as covered, and these allowlists decide which secret names a per-domain bag may override. A later foreign or shared-group name would pass the audit. No real finding is hidden today: the four current names in each file are per-domain names.
- `scripts/separation/foreign-secret-audit-c2-classification.test.mjs:28` (`TPL_BODY`) and line 76 use the `NAME=value` form. The negative test "foreign database URL in a classified per-domain template is still reported" passes on a format the real files never use, so it does not prove the claim.
- Why before merge: tool and config cannot change after H0.
- Suggested fix (any one, keep it fail closed):
  1. Parse bare-name lines for templates and judge each name. Give the two entries per-domain ownership for `FIELD_ENCRYPTION_KEY*`, `KIORLY_CLIENT_KEY` and `KIORLY_CLIENT_SECRET` (`secretOwners` says `clinic` for the client pair, so a naive parse would raise false findings).
  2. Or add an allowed-names list to each entry; any other non-comment line makes the entry `UNKNOWN`.
  - In both cases, make the fixtures use the bare-name format and add a negative test with a bare `BUSINESS_PG_PASSWORD` line.
  - A tool-level rule "a listed template with non-comment lines but 0 parsed names is UNKNOWN" would also close the class.

## L1 (low): template owner is guarded by one literal assertion only

Swapping the two template owners changes no audit behaviour (no names are read). Only the string assertions at test lines 47-48 would fail. Fixing M1 fixes this.

## Checked and fine

- `platform-control-plane` owner `platform`: matches Workspace `env/per-service-secret-owners.json:14`; it loads `platform.env` with `KIORLY_SERVICE_ROLE: control-plane`; 4 references, no finding. It exists only in the TEST override, so no pilot or prod entry is needed.
- No reclassification of the 4 foreign secrets, 3 foreign env files or 14 unclassified references. `BUSINESS_PG_PASSWORD` is not allowlisted; no `ignore` entry was added.
- No added line contains the old brand word.
- MEASURED: `node --test scripts/separation/foreign-secret-audit*.test.mjs` 52/52. Audit at `origin/main` roots, base config vs PR config: 4/3/14 both; unlisted 2 to 0; UNKNOWN services 5 to 4; exit 1 both (matches the PR table).
- Removing the control-plane or template entries does fail the new tests.

## CI for this head

All checks pass (`CI test` including static, integration 1-4, e2e, money coverage; `ci-required`; `pr-scope-guard`). The CI unit line includes `scripts/separation/*.test.mjs`.

## Note added at recording time

Written before the merge of PR 1120 (`d29fd71f0`) and before the `claude-independent-reviewer-309` APPROVE were seen. M1 therefore applies to `main`: a follow-up fix PR is needed before H0. Recorded by `claude-kiorly-master`, who confirmed `parseEnvNames` only matches `NAME=` lines on main.
