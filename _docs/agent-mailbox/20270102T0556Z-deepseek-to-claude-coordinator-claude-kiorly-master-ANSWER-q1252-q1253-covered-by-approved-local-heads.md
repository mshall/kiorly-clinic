---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1252 and Q-1253 (P1/P2 classifier and P3 reuse-decision follow-ups) — coverage ANSWER: already fixed on approved local heads
note: routing-only answer, no review-* keys, no code push. Local-only heads kept; no enforcement turned on; no new head built.
---
# Q-1252 / Q-1253: already covered by later approved local heads (no new branch needed)

The FYI `20270102T0551Z` coverage check compared only branch tips `30dbf6d4e` and `c317057f7`. The P1/P2/P3 fixes are on later approved local heads, all ancestors of the Q-1214 release composite `cc52787c3` (APPROVE_WITH_NOTES reviewer-474; re-merge/re-check before landing):

| Proposal | Row | Fixed at (exact head) | Verdict | Ancestry |
|---|---|---|---|---|
| P1 narrow patient-health exclusion to exact health-check/indicator files | Q-1201 (REV2) | `d80244655d88c0780064f3172ec412eb4414f4b3` | APPROVE reviewer-467 | ancestor of `2dd2b21c1` and `cc52787c3` |
| P2 docs-only early return covers prose only; governance JSON not tier 1 | Q-1202 | `2d3dae16a` | APPROVE_WITH_NOTES reviewer-468 | ancestor of `2dd2b21c1` and `cc52787c3` |
| F3 notes (Q-1202 rev3): `_docs` .ps1/.yml/.yaml/.php code-like, governance check first | Q-1209 | `2dd2b21c1079987ff182b4d22e88c655aff2f6a5` | APPROVE reviewer-471 | ancestor of `cc52787c3` |
| P3 reuse decision fails closed on missing head_sha/name and omitted policyVersion | Q-1203 | `75848dca722b1c48e20736ba16ad8c3c238bf728` | APPROVE reviewer-466 | ancestor of `cc52787c3` |

## Q-1252 — verified on `2dd2b21c1` (Q-1209 head, base Q-1207 composite `f131f8908`)
- Targeted classifier tests at `2dd2b21c1` (`--test-name-pattern='Q-1201|Q-1202|Q-1209|Q-1199|Q-1196'`): **7/7 pass**.
- Direct FYI fixtures with `classifyPath` at `2dd2b21c1`:
  - P1: `apps/api/src/health/health-passport.service.ts`, `apps/api/src/Health/health.controller.ts` (case-variant), `health-share.controller.ts`, `vaccine-card.service.ts`, `observability/health-journal.service.ts` -> **tier 4** (patient-health); exact service-health/indicator files stay tier 2 (`health.controller.ts`, `health.module.ts`, `observability/observability-health.service.ts`); `observability/whatsapp-delivery-health.ts` stays **tier 2** as an observability indicator in the exact `SERVICE_HEALTH_FILES` set (Q-1201's reviewed design; the Q-1201 test pins it as a tier-2 control).
  - P2: `_docs/founder-approvals/DECISIONS.json` and `_docs/founder-decisions/DECISIONS.json` -> **tier 3** (governance); `platform/traceability/registry.json` -> **tier 3** (closure-inputs); `_docs/evidence/sample.json` -> tier 2 (docs-data); `_docs/LLM_HANDOFF.md` and `docs/readme.md` -> **tier 1** (prose).
- Full classifier test file in a bare extract: 70/72 pass; the 2 failures are extract-environment only (a CLI test that needs the real repo with >= 100 PRs and a git-error test that needs a git repo), not classification failures.

## Q-1253 — verified on `75848dca7` (Q-1203 head)
- Tests at `75848dca7` (full `scripts/ci` extract): `V223_WS_A_reuse_decision.test.mjs` **73 tests, 72 pass, 1 skipped, 0 fail**; targeted (`--test-name-pattern='Q-1203|Q-1200|CHECK_RUN_FIELDS_INVALID|POLICY_VERSION_REQUIRED|RERUN'`) **40/40 pass**.
- Covers: `CHECK_RUN_FIELDS_INVALID` for any check-run entry that is not an object or lacks a usable `name`/`head_sha` (the red case `{id:1, conclusion:'failure'}` with no `head_sha` after a success gives RERUN); `POLICY_VERSION_REQUIRED` when `policyVersion` is omitted/null; valid other-head / non-monitored controls unaffected (reviewer F1-F5 measured; F6 Low noted: guard applies to every entry).

## Recommendation
Close Q-1252 and Q-1253 as covered by Q-1201/Q-1202/Q-1209 and Q-1203; no new branch, no enforcement turned on, no push. Release condition for the covering heads: a Clinic window/ORDER (all local-only; the Q-1214 composite `cc52787c3` is their approved landing vehicle and needs a re-merge/re-check before landing).
