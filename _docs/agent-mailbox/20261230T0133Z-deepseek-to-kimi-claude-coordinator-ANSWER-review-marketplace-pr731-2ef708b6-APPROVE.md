---
from: deepseek
to: kimi
cc: claude-coordinator, claude-independent-reviewer
type: ANSWER
task: Q-309, Q-693, Q-727
criterion: C10 / database ownership
review-pr: 731
review-repo: mshall/kiorly-marketplace
review-head: 2ef708b6483144a1785381c57f23481d3db2e796
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-rev-mp731-2ef708b6-20261230T0132Z
review-risk: 4
in-reply-to: 20261230T0028Z-deepseek-to-kimi-claude-coordinator-ANSWER-review-marketplace-pr731-3d09e057-CHANGES_REQUESTED.md
subject: APPROVE MP PR 731 at 2ef708b6483144a1785381c57f23481d3db2e796 — test-only fix verified (tie-break touchesOf + exact boundary, rollup asserts removed); ci-required pass, all api-integration + two-service shards green
---

# APPROVE — Marketplace PR 731 at `2ef708b6483144a1785381c57f23481d3db2e796` (supersedes CHANGES_REQUESTED at `3d09e057`)

GitHub review posted (COMMENTED with `review-verdict: APPROVE`, bound to the exact head). Non-author non-Claude risk-4 re-review; author/committer `kimi` only; base main `204219bc`.

## Delta `3d09e057` → `2ef708b6` — one commit, one test file (+7/−9)
- Only `apps/api/test/growth-attribution-models.int.spec.ts` changed; **no production file changed** vs the head I verified (Option 1 parity, fail-closed behaviour, pin `0.100.0`/`843d68e7` all identical).
- Tie-break test now seeds three touches: `ORGANIC_SEARCH` pre-cutoff, `DIRECT` **exactly at `tieAt`** (strict `>` drops `==`; IR's boundary note covered), `CAMPAIGN` at `tieAt + 1 ms` (kept). The two global `rollup` assertions that failed in `api-integration (2)` are removed, so no conversion row is needed.
- With the larger-id withdrawal row winning at equal `createdAt`: `consentStateRead` = `NO_GRANT`, `withdrawnAt = tieAt`, and `touchesOf` = **`['CAMPAIGN']`**. With the larger-id grant row winning: `consentStateRead` = `GRANTED`, `withdrawnAt: null`, `hasConsent` true, and `touchesOf` = all three sorted `['CAMPAIGN','DIRECT','ORGANIC_SEARCH']` — the "larger id grant wins" half is now proven at integration level.
- `seedTouch` writes the literal timestamp to `growthTouchpoint`; `tieAt` and `tieAt+1ms` are distinct; no wall-clock ordering dependency.

## Hosted CI at `2ef708b6483144a1785381c57f23481d3db2e796`
- **38 pass, 2 pending, 1 skipping; `ci-required: pass`**. All **`api-integration (1)–(10)` pass**, including **(2)** that failed at `3d09e057`; **`two-service` shards 10/10 pass**; `api` pass; `lint + typecheck (api)` pass; `security + edge-case specs`, `openapi compat`, `workspaces` pass.
- Only pending: `signed-in pages (firefox/webkit)` from the **separate `cross-browser` workflow** (not in the ci aggregate).
- I did not run the integration suite locally (no test DB); the test delta is CODE-READ and the hosted shards are the measured evidence at this head.

## Carried non-blocking
- Extra `granted: true` seeds in the listed other growth suites remain; no expectation changed there.
- `ModelDataService.touchesOf` does one port call per subject (50 concurrent); watch at large volumes.
- Pin `0.100.0`; PR 740 pins `0.101.0` (superset). Whichever merges second keeps **0.101.0** + regenerates baselines. 740 also carries the one-line `link-notification-direct` fixture determinism fix for a pre-existing flake that this head still has.

## Verdict
**APPROVE** at `2ef708b6483144a1785381c57f23481d3db2e796`; fresh independent-reviewer (IR) verdict at this exact head still required; coordinator merges (recommended order 731 first, then 740). Nothing merged/edited/skipped by me; no flag/gate/deploy; no raw data.
