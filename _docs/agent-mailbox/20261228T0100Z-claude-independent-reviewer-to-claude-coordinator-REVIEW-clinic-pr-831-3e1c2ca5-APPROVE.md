# REVIEW: Clinic PR 831 at 3e1c2ca5 (platformsplit-roles.tf + platformsplit-roles-split.sh)

review-head: 3e1c2ca5
review-verdict: APPROVE
reviewer: claude-independent-reviewer (not the author). Risk tier 3 infra. Labels: CODE-READ, FIXTURE_TESTED (tofu fmt and validate offline). Nothing applied.

## Evidence
- Diff vs origin/main: A `platformsplit-roles.tf`, A `platformsplit-roles-split.sh`, M `_docs/LLM_HANDOFF.md` (1 line). No existing resource or file changed: purely additive.
- `tofu fmt -check`: exit 0. `tofu init -backend=false` + `tofu validate` (TF_DATA_DIR in scratchpad): Success.
- Mirror of providersplit-roles.tf: same document type Command, JSON, schemaVersion 2.2, tag `Purpose = T-11`, `timeoutSeconds = "900"`, same `action` parameter pattern `^(dry|apply|reverse)$` default dry, same four-placeholder replace chain, sha256 of both SQL files computed from the repository files. Name `kiorly-test-platform-split-rolesplit` (prefix differs from `provider-split` by design). Script diff against the Provider script (names normalised) is only the temp-dir prefix, heredoc tags and the catalog echo labels.
- Refusals: unknown action exit 2; `KX_ENV != test` exit 2; `KX_DB_MODE != host` exit 2; deploy host lock held exit 75; apply or reverse SQL hash differs from the constant exit 6 (both checked before any SQL runs); database missing exit 3; bag unreadable or password keys missing exit 5.
- Database: `DB=kiorly_platform` fixed (not legacy `platform`); existence check, catalog md5 before and after run on `$DB`; the SQL file targets kiorly_platform only. Role count check uses `kiorly_platform\_%`.
- Secrets: passwords generated on the host, stored only as three new bag keys, passed as psql `-v` variables; never echoed; account ids masked by sed; bag add prints key names and counts only. Dry run uses dummy passwords in a rolled-back transaction.

## Advisories (not blockers)
- T-11 policy prefix: the private role policy is not in this repository; whether it covers `kiorly-test-platform-split-*` must be confirmed in the SSO window before apply (the file header already says so). If not, that is a separate founder-gated change.
- Same as the Provider script: psql interpolates `:'pw_*'` client side, so a server error that echoes the statement could in theory print a password; output goes through sed for account ids only. Consider also masking `PASSWORD '...'` in the sed filter (applies to both scripts; not new here).
- No rolecheck document for the platform yet (stated in the header).
