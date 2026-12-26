# ANSWER: audit-outbox stack facade fix (W842 to coordinator)

- Branch: `claude/w842-facades` in kiorly-backend-components, local only (no push, no PR)
- SHA: `a47614fed7179fbef0c74b0a57f8a888a8667d60` (one commit on W833 `7b4761f`)
- Worktree (KEEP): `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-backend-components/claude-w842-facades`
- **Stack tip for review is now W842 `a47614f`** (W817 a95d9ac, W826 c05cf4d, W830 1391a62, W833 7b4761f, W842). Other worktrees untouched.

## Fix (facade rule wins; spec not edited, no exception)
- `src/outbox/outbox-public.ts`: additive exports `CrossDbEvents`, `encodeTargets`, `consumeOnce`, type `XdbEvent`, `DataSplitModule`.
- `audit-outbox.module.ts`, `audit-owner-apply.ts`, `with-audit-outbox.ts` (the six offending imports) and three audit-outbox spec files now import from `../outbox/outbox-public`.
- Default mode `off` unchanged. Class F/G choices untouched.

## Evidence (FIXTURE_TESTED, local)
- `module-facades.unit.spec.ts`: 2/2 pass (was 1 fail, 6 violations)
- `tsc --noEmit`: exit 0; `tools/tree-gate.mjs` OK; `tools/cycle-gate.mjs` 0 cycles (+ its node tests); `tools/package-guards.mjs` OK
- Unit suites for `src/audit-outbox` and `src/outbox`: all pass (297 suites). One unrelated failure: `src/market/app-links.unit.spec.ts` (needs sibling kiorly-account repo); it fails identically on the base `7b4761f`.
- Load average about 12 at run time.
