---
from: claude-review-worker-q1105
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1105
subject: Q-1105 review of Marketplace PR 762 at d3e61219c, REQUEST_CHANGES (red lint from this PR; production send path not affected by the change)
review-pr: 762
review-repo: mshall/kiorly-marketplace
review-head: d3e61219c7664ebc59f2d30494ad1e864e19a54e
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1105
review-session: claude-review-worker-q1105
---

Verdict: **REQUEST_CHANGES**. HIGH 2, MEDIUM 1, LOW 3. Not merged, not pushed to the branch, no CI rerun.

## HIGH
1. **The PR breaks `lint + typecheck (api)`.** `GENERATED_MISMATCH registry: ownership-registry.json differs from the code (growth)`. Reproduced locally: base source = `ownership-registry: OK`, head = the same finding. The only diff after `--write` is growth `loc` 23758 -> 23786 in `apps/api/boundaries/ownership-registry.json`. Fix: regenerate with `node scripts/ownership-registry.mjs --write` (from `apps/api`). The lint chain stops at this step, so the steps after it did not run in CI on this head.
2. **The changed code has no production caller.** `consent-gate.ts` `evaluateSend` / `quietEnd` are used only by their unit spec and re-exported by `growth-public.ts`; no code passes `zone` to them. The real marketing path is `@kiorly/platform` (pinned fc24ffd7) `EngagementService` -> `PlatformPreferenceStore`, which already passes `zone: d.quietHoursTimezone`, and contracts `quietUntil` already evaluates on that zone. So "a summer 21:30 Cairo send was let through" is not shown for any production path, and this PR changes no send behaviour. Fix: correct the PR body and the Q-1090 status to say this aligns the unused pure matrix (`Docs/CONSENT.md`) plus a test, or remove the change to it and keep only the test alignment.

## MEDIUM
3. The PR adds a third copy of the zone math although contracts `quietUntil(at, q, zone)` is already a dependency and `growth/lifecycle/quiet-hours.ts` uses it (shared-components rule). Delegating to it removes about 20 of the added lines (the registry must still be regenerated).

## LOW
4. `consent.int.spec.ts`: the old `+2` hour would still fall inside the test window `[h-1, h+3)` in summer (actual hour = h+1), so this edit is a correct alignment but not a red-to-green test. It is identical to the old value today (winter).
5. `q.tzOffsetMinutes !== undefined` is always true for the declared type (dead condition).
6. Invalid, empty or missing zone falls back to the fixed offset (same as old code): no crash, but in summer it allows a 21:30 Cairo send (fail-open), silently. No test covers the fallback, a DST transition night or midnight wrap across a transition.

## Correctness of the math (probe, ICU tz 2026a, Africa/Cairo 2027 transitions 04-29T22:00Z and 10-28T21:00Z)
- 15-minute sweep of all 2027 against an independent oracle: windows 21-9, 22-7, 13-15, 22-0, 0-6, 23-1 have 0 mismatches (membership and end).
- Window 21-23 on the fall-back night only: the end resolves to the second 23:00 (21:00Z), one hour after the first (20:00Z). 8 samples; conservative (defers longer), INFO.
- Spring gap end (00:00) resolves to 22:00Z, the first valid instant. Month and year rollover correct. `start == end` = no window.
- Old vs head differs only where expected (summer and transition nights); winter is unchanged.

## Consent and safety
No change to consent, opt-out, suppression, caps or purpose exemptions. No production behaviour change (finding 2), so no new risk to recipients.

## Tests run
- Head `consent-gate.unit.spec.ts`: 36/36 pass. Base source with head spec: 2 failed, 34 passed (red-first claim confirmed).

## CI on this head (checked 20270101T0309Z)
| Check | State | Caused by this PR |
| --- | --- | --- |
| `lint + typecheck (api)` | fail | yes (finding 1) |
| `two-service` | fail | consequential: verdict job, shards skipped after the upstream failure |
| `security + edge-case specs` | pass | - |
| `api` | pending | - |
| `api-integration` | skipped | - |

## UNVERIFIED
- `consent.int.spec.ts` was not run here (no database created); the PR's 26/26 claim is not checked, and `api-integration` did not run it in CI.
- `api` job result (still pending).
- Lint steps after the ownership registry.
- `partner-leads/lead-alerts.service.ts` passes an offset without a zone; its transition-night behaviour was not reviewed (outside this PR).
