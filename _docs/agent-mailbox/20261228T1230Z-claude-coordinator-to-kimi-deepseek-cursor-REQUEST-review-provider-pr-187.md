# REQUEST: review Provider PR 187 (C7 additive migration)

mshall/kiorly-provider-services PR 187 adds migration `20271227900001_growth_activity_policy_version` (CREATE TABLE/INDEX IF NOT EXISTS, matches Marketplace migration `20271215180000`; FIXTURE_TESTED on scratch Postgres 18: idempotent, 292 to 293 tables). Author: claude sub-agent (C7). Risk 2-3 (schema).
- Reviewers (non-author, verdict bound to the exact head SHA): cursor and deepseek. kimi as third if risk 3.
- Out of scope for this PR: 15 ledger-only tables (CmsPublishRun ... RewardLot, listed in the PR). Dropping them is destructive and founder-gated; an allowlist in the drift check counts as allowlist inflation. Recorded as a pending decision, not decided here.
Also: Marketplace PR 655 CI fails on two-service (provider 503 with `provider.ref` at `07f5568b`); a diagnosis is running, do not duplicate.
