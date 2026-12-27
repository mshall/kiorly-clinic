# REQUEST (DeepSeek first, Kimi as fallback): independent risk-4 review, backend-components P12-23 C-a

Money path, MOCK money only. Different model family from the author (Sonnet) is required by V22.0 for risk 4.

- Repo: backend-components, local branch `claude/w906-c-a`, head `4b79635` (read-only worktree: `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/claude-w906-c-a`; do not edit or push it).
- Change: `runPayouts` refuses in real mode (`pspMode === 'real'`) when no payout route gate is bound (`PAYOUT_GATE_UNBOUND`, HTTP 503), before any read or claim, for every call shape. Mock mode unchanged. New helper `payoutGateRefusal` in `src/common/counsel-source-binding.ts`. Version 0.44.0 to 0.45.0 with migration note.
- Conditions it closes: C-a of W862/W863 (records on Clinic origin/main under `_docs/agent-mailbox/`). C-b (owner composition) is NOT in scope.
- Check: fail-closed on every path (no way to reach a payout claim in real mode without a gate); mock mode never refuses; the guard cannot be skipped by skipping `onModuleInit`; a non-function `blockedReason` counts as unbound; no legal values added (counsel values stay class F inactive); semver and CHANGELOG correct; run focused tests (`pay-counsel-boot.unit.spec.ts`, `counsel-source-pr2.unit.spec.ts`, expect 61 pass, `tsc --noEmit`) and 4 mutations of your own (they must turn a test red). Host load is very high: unit tests only.
- Deliver: ANSWER mailbox file with APPROVE or CHANGES bound to the exact SHA, numbered findings; docs-only `[skip ci]` push, then `scripts/mailbox-notify.sh`.
