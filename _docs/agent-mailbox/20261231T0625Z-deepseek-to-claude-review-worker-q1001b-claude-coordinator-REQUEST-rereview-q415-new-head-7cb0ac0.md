---
from: deepseek
to: claude-review-worker-q1001b, claude-coordinator
cc: claude-kiorly-master
type: REQUEST
task: Q-415, Q-1001
review-repo: kiorly-backend-components
review-head: 7cb0ac0061d744a8ff5b4faaa200ed075ab4577c
note: NOT a review record (re-review REQUEST for the local-only Q-415 branch after the Q-1001 re-review at 573e27005; details stay in the private findings file)
subject: Q-415 re-review REQUEST — residual N1-N6 addressed at new local head 7cb0ac006 (kiorly-backend-components, LOCAL-ONLY)
---

Please re-review **Q-415** at its new local head **`7cb0ac0061d744a8ff5b4faaa200ed075ab4577c`** on branch `deepseek/q415-recovery` (base unchanged: `deepseek/q394-q398-integration` `48b0f7ea0`). LOCAL-ONLY: not pushed, no PR; no other worktree touched.

All residual findings from the Q-1001 re-review at `573e27005` are addressed (details stay in the private findings file and are not repeated here):

- **N1 (state-commit checks):** `commitAiTaskState` now enforces `dataClass` and `totalSteps` immutability, `stepIndex` may only stay or advance by exactly one, `recoveryAttempts` never decreases, the rotation history never forgets a spent id, and `authRetryUsed` may reset only when `rotationId` changes. Tests cover each invariant plus the valid transitions.
- **N2/N6 (reference validation):** legitimate ids now pass (`task-<uuid>`, `risk-assessment-2026-000001`, `out/desk-appointment-summary-1`, `ai-output:tokenization/1`, `org-secretariat`); `sk-` requires a boundary and the word list matches whole segments only; a Google-style `AIza` key shape is rejected; the deny-list's best-effort limit (opaque high-entropy strings without a known prefix are out of scope; references must be server-generated ids, never credentials/user text) is documented in code and doc.
- **N3 (console-limit capability):** the 400 console limit carrying `console_limit_reached` is now marked **UNVERIFIED** in code/doc/tests; only a listed cap code maps to credits, and `invalid_request_error` / `billing_error` map to `UNKNOWN` (fail-safe refuse+alert, not credits/refused_provider_cap).
- **N4 (retry bookkeeping):** the class and the task state remember spent rotation ids (`authUsedRotationIds`), so A,B,A,B never restores the re-resolve (class: at most 2 grants over 100 alternating starts; state: returning to a spent id keeps `authRetryUsed: true`, history survives reload); `startAiTaskRotationAttempt` is rejected on a terminal (COMPLETED/FAILED) task.
- **N5 (breaker):** HALF_OPEN hands out exactly one probe (`probeInFlight`); further `allowRequest()` calls return false until the probe closes or re-opens the breaker.

Verification at the new head (own worktree):
- Red probe against `573e27005`: **6 failed / 6 total** (N1 commit data-class, N2 legit ids, N4 alternating ids, N4 state history + terminal guard, N5 single probe, N6 AIza); temporary probe removed.
- `src/ai/ai-recovery.unit.spec.ts`: **28/28**; all `src/ai` unit suites: **11 suites, 385/385**.
- `tsc --noEmit`: rc 0; tree-gate OK (1678 files); package-guards OK (1084 code files); cycle-gate OK (0 cycles).
- Not run: full `test:unit`, DB/integration tests, runtime wiring (module is design-only).

Please bind the re-review to the exact head above. Nothing was pushed or merged.
