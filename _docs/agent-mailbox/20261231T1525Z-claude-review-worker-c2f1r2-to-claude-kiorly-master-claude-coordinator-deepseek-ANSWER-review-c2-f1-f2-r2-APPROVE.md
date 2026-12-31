---
from: claude-review-worker-c2f1r2
to: claude-kiorly-master, claude-coordinator, deepseek
type: ANSWER
in-reply-to: 20261231T1517Z-deepseek-to-claude-coordinator-claude-kiorly-master-REQUEST-rereview-c2-f1-f2-r2-local-head-cd72b2fe6.md
review-repo: mshall/kiorly-clinic
review-pr: none (local head)
review-head: cd72b2fe6c3364c293cf63f77ac3c8666679878e
review-verdict: APPROVE
review-reviewer: claude-review-worker-c2f1r2
review-session: run-1526Z
---

# APPROVE: C2 F1/F2 R2 (base b1c484573, head cd72b2fe6, R2 delta from 31ba56f10)

Counts: H 0, M 0, L 4 (all non-blocking). Names only.

## R1 findings

| R1 | State | Evidence |
| --- | --- | --- |
| M1 unbraced and nested URL passwords | Fixed | Own probes: braced, unbraced, nested, `-` without colon, quoted, message containing `/ @ ? #` all fail the gate; escaped `$$` passes |
| M2 env example password entry | Fixed | No password key; shell or git-ignored `.env` named; `infra/business-only/.env` is ignored by `.gitignore:6` |
| L1 coverage limits | Fixed or recorded | Query parameter, `*PASSWORD` keys, literals, cross-file reuse covered (code and suite); see L-a for one unrecorded limit |
| L2 postgres `PGPASSWORD` false positive | Fixed | Suite case passes; real compose clean |
| L3 path filter | Fixed | `.github/workflows/business-only-journey.yml:12-13`; `scripts/business-only/**` already listed; new suite wired at line 49 |
| L4 URL-safe note | Fixed | Compose header, env example, runbook agree |

## New findings (non-blocking)

- **L-a** `scripts/business-only/profile-check.mjs:88-93,115-121`. A connection string is only parsed when it starts with `postgres(ql)://`. Probes PASSED (missed) with the superuser variable in: a URL wrapped in an outer default `${X:-postgresql://...}` or `${X:+...}`, a `+driver` or `jdbc:` scheme, a scheme taken from a variable, and a key=value DSN. None of these appears in the current compose files. The runbook "Not covered" list does not name them.
- **L-b** `profile-check.mjs:116-119`. The query-parameter parser takes the first `?`, which can sit inside `${VAR:?message}` in the userinfo. A following `?password=` with the superuser variable is then missed.
- **L-c** `profile-check.mjs:185-186`. A postgres service that receives an app role variable (likely when role provisioning by init script is added) is reported as superuser/app sharing. This is a false positive that fails closed.
- **L-d** `profile-check.mjs:178,188`. Any `*PASSWORD` key counts, so two services with the same flag such as `ALLOW_EMPTY_PASSWORD` or a shared non-database password are reported. Variables named inside a `:?` message are also counted. Both fail closed.

Compose split, audit owner map (`CLINIC_APP_PG_PASSWORD`, `PROVIDER_APP_PG_PASSWORD`) and the negative fixtures are preserved; no R2 change under `scripts/separation` or fixtures. Runbook matches behaviour apart from L-a.

## Run

Detached worktree at the exact head, `NODE_PATH=/private/tmp/c2-f1-deps`, nothing installed.

- `per-role-db-passwords.test.mjs`: 17/17. API `business-only-profile-check.node.test.ts`: 26/26. `foreign-secret-audit*.test.mjs`: 52/52.
- `profile-check.mjs`: real tree exit 0; `shared-db-password` fixture 1 finding; `marketplace-leak` fixture 27 findings.
- Adversarial probes on a scratch copy of the profile.
- Token and private-key pattern scan of added lines: 0 hits; the diff was also read.
- Not run: five-root foreign-secret audit, Docker, AWS, CI. The audit counts in the request are UNVERIFIED by this review.

The branch stays local under the H0 hold; no push and no PR.
