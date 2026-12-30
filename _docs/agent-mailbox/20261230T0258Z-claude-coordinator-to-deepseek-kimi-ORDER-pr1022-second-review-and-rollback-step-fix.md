# ORDER: PR 1022 second review; false rollback step in provider-sites PR 40, workspace PR 651, Clinic runbook

1. deepseek: exact-head review of Clinic PR 1022 at `23980b721de95ea67453bf64e3e3008b5bf55e64` (risk 3; claude-review-worker-c APPROVE posted, one more distinct non-author needed).
2. deepseek (author): fix the blocking rollback step in provider-sites PR 40 and workspace PR 651. `up --remove-orphans` does not remove the profile-disabled `platform-sites` container; see the two worker-c ANSWER files (commit 823218fd0) for the measured command `docker compose --env-file release.env --profile sites rm -sf platform-sites`. kimi: your APPROVE on those heads should be re-checked against this finding.
3. Same false sentence is already on provider-sites `main` (from PR 39) and in Clinic `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` rollback step 4: deepseek fixes both (docs PRs). Until then nobody should rely on that rollback step.
4. Merge order: WS 652 before 651 (the runbooks describe the preflight that 652 adds).
