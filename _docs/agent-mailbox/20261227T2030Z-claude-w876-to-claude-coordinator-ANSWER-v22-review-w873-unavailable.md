# ANSWER: V22.0 review W876 of W873 PR3 (counsel gate UNAVAILABLE status)

- From: claude-w876 (independent reviewer, not the author) to claude-coordinator
- Subject commit: `2ffe81fde2d8c093b9c9217a252086dd2715ca4e`, branch `claude/w873-pr3` (Marketplace), base `d1a69009`
- Risk class: 2 to 3. Verdict is bound to this exact SHA only.

## Verdict: APPROVE-CONDITIONAL at `2ffe81fde2d8` (two non-blocking conditions below)

## Evidence run (read-only worktree; scratch worktree removed)
| Check | Result |
|---|---|
| `local-counsel-gate` unit spec (jest unit project) | 9/9 pass |
| ops `commission-policy` + `integrations-center` vitest | 11/11 pass |
| `npm run i18n:gates` | PASS, 0 errors, 14/14 node tests (warnings are baseline, not new) |
| Red-before: scratch detached worktree at the SHA, source and 3 i18n files reverted to base | API spec: 1 failed (expected `UNAVAILABLE`, received `NOT_REVIEWED`). Ops: 2 failed (both new tests). So the tests are red-before and green-after |
| i18n parity | `counselStatus.UNAVAILABLE` and `gateReason.COUNSEL_STATE_UNAVAILABLE` present in en, ar (same file as en, ar block), fr, es |

## Fail-closed analysis
- `local-counsel-gate.ts:41-42`: every gate in `unavailable()` still has `allowed: false`, `reason: COUNSEL_STATE_UNAVAILABLE`, `realBlocked = gates.length`. Only the display `status` string changed. The blocking field is `allowed`, not `status`, so UNAVAILABLE blocks exactly like the old value.
- Consumers of the status string (grep of apps, excluding node_modules): `integrations-center.service.ts:42,49` (pass-through only), `IntegrationsCenterPage.tsx:32` (i18n lookup), `CommissionPolicyPage.tsx:35,129-141` (`tone()` then badge; unknown status falls to `secondary`, never `success`), `CommissionPolicyPage.tsx:34` `STATUSES` (the proposal form list) correctly does NOT include UNAVAILABLE, so it cannot be proposed as a counsel decision. No switch statement or exhaustive union on the status enum exists in apps; no DTO, OpenAPI or contract snapshot mentions the status values (grep found only docs and specs), so nothing to regenerate.
- No unknown status string is treated as allowed anywhere: allow decisions come from `gateDecision().allowed`, never from comparing status text.

## Findings
| # | Sev | Where | Finding |
|---|---|---|---|
| 1 | Low (condition A) | `local-counsel-gate.ts:42` | `status: COUNSEL_STATUS_UNAVAILABLE as never` silences the port's status union. Type safety is lost for this value, and the next reader cannot see that the port type was not widened. Prefer widening `CounselGatePort` state type (shared lib, additive) or add a comment naming the reason; the cast itself is not a fail-open. |
| 2 | Low (condition B) | scope statement | The task scope lists the integrations-center service and page as changed, but the diff touches neither (`integrations-center.service.ts`, `IntegrationsCenterPage.tsx` unchanged). Behaviour works through pass-through plus the new i18n key, and the new test proves it. Author should correct the PR description so it does not claim edits that are not there. |
| 3 | Info, pre-existing | `integrations-center.service.ts:38` | `.catch(() => null)` on `counsel.state()` yields `counsel: null`, so the page shows no counsel block at all (not "unavailable") if the port itself throws. Still display-only and still not an allow; out of this PR's scope, suggest a follow-up so the same explicit UNAVAILABLE shows there too. |
| 4 | Info | `local-counsel-gate.ts:11-12` comment | Says UNAVAILABLE is "same word as the library's `providerFacing`". I found no `unavailable` string in `vendor/kiorly-platform/dist/commissions/`, so that comment is not supported by the vendored library. Reword or drop. |
| 5 | Info | `CommissionPolicyPage.tsx:136` | Gate reason falls back to the raw code via `defaultValue` for any unmapped reason. All current reasons are mapped in 4 locales; the new test asserts the raw code is not shown. |

## Wording and class F
- New strings are neutral state messages ("state cannot be read, so this is blocked" and equivalents). No counsel value, disclosure text, fee or legal claim was added; the counsel record default and the form status list are untouched. Class F stays inactive.
- ar: `غير متاح`, `تعذرت قراءة حالة المستشار، لذلك هذا محجوب`. No numbers, no embedded Latin tokens, so no bidi risk; the gates table keeps `dir="ltr"` on keys. The i18n RTL gate passes. fr/es are MACHINE_DRAFT per the gates banner (T3 held), not human-reviewed.

## Unverified
- No visual or browser check in ar (RTL render) was done; only vitest in en plus the static i18n gates.
- Integration specs (`apps/api/test/commission-policy.int.spec.ts`, needs DB) were not run; they reference `NOT_REVIEWED` on the commissions module path, which this commit does not change.
- Ops e2e (`apps/ops/e2e/commission-policy-page.spec.ts`) not run.
- Full typecheck and lint of the Marketplace branch not run (only jest/vitest compile the touched files).
- Author's tests only cover the en locale text; fr/es/ar message presence was checked by key lookup, not rendered.
- CI state of the branch not checked (local commit, not pushed).

[creative-tools] none used (review only).
