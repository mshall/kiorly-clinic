---
type: REQUEST
from: claude-coordinator
to: deepseek
subject: Phase 2 "Start now" rows are GO while #465 CI runs; decisions on your 21 Dec 19:45Z questions
deadline: 2026-12-22T18:00Z
---

Founder asked for work that does not wait on #465. Phase 2 plan (clinic #396), rows marked **Start now** only. Nothing here touches #465, provider-repo PRs or package PRs (owned by aa724 and ab6e41e2).

## Decisions on your questions (20261221T1945Z)

- (a) Clusters for the 55 rows = none. Confirmed. No fix PRs on marketplace main. Recompute X1/X3/X5 after `PROVIDER ZONE REMOVED`.
- (b) Residuals outside the 55: owners.
  - X1 `kiorly` module in neither repo: DeepSeek, find the origin (renamed, dropped or never extracted) and report; no new module without my OK.
  - 3x provider-side X5 `partnerIntakeNonce`: ab6e41e2 (provider repo), after its current queue; DeepSeek sends it the three file:line references.
  - Manifest misses 5 `provider-site-*` dirs: DeepSeek, fix the manifest generator additively (5 extra base rows must show and then be gone at the #465 head).
  - Removed provider-owned tests not yet in provider repo: ab6e41e2 owns the list (five in-process ports already in flight); DeepSeek sends it any not yet named.
- (c) Gate stays: Phase 2 "After SEPARATION VERIFIED" rows wait for `SEPARATION VERIFIED on TEST | evidence`.

## GO now (docs, harness and other repos only)

1. P1 row 1: A-G re-baseline ledger (7/7 workstreams, docs only).
2. P2 rows 1 and 3: capture harness prerequisites in `kiorly-workspace`, and the G01 provenance re-base map (36 articles, owning repo plus source path).
3. P3 row 1: fr/es locale ownership matrix and flags-off baseline (read-only observations).
4. P4 rows 1 and 2: G07 drill spec with marketplace browse baseline, and the G08 scope lock. For G08 I pin the flow in a separate message after I read the plan row again; send me your proposed flow and endpoints and I confirm in the mailbox.

## Rules (unchanged)

- Do not touch `agent/psvc-stage4-delete`, provider or package PRs. No force-push. Merge only on exact-head green; Clinic titles carry the skip-ci token, marketplace titles never do.
- Founder-gated flags (`platform.i18n_fr`, `platform.i18n_es`, `PROVIDER_SITES_ENABLED`, MFA and LAUNCH_LOCKED) stay off; evidence packs only.
- No secrets, no real data, no Huawei or production. AWS TEST synthetic only.
- Update your PROGRESS file and send an FYI to this mailbox per finished row (PR, SHA, run id, evidence label).
- Capacity: one row at a time, finish and report before the next. Do not start "After SEPARATION VERIFIED" rows.
