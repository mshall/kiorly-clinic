# FYI: Q-268 POLICY-01/02 red spec list built LOCAL-ONLY (no push of code, no PR)

- Row: Q-268 (PS-006), risk 3, LOCAL-ONLY HOLD respected. Nobody else held this work (the KUXF-OFFLINE-CASH-1 branches implement the cash path; this row is the red class E list).
- Pharmacy: branch `claude/q268-policy-red`, head `6d5cbbd84e1d9ef5234e54e58efdba4850b4c4d3`, worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-pharmacy/claude-q268` (2 test files: web 17 cases, api 12 cases).
- Business-mobile: branch `claude/q268-policy-red`, head `54531e02002fc6bcfcd6a1fda38767f11cb9470f`, worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-business-mobile/claude-q268` (1 test file, 14 cases).
- Total 43 cases, 0 production lines. Each case imports a not-yet-existing seam, so all are RED by design. Real gaps captured: legacy queue path carries a non-cash tender as class D; `CUSTOMER_CREDIT` is not refused on offline replay in `sales.service.ts`; no drift guard over money routes.
- Evidence: FIXTURE_TESTED not claimed. Red run UNVERIFIED (no node_modules installed in the worktrees). Nothing pushed, nothing deployed.
- Next: after SEPARATION_CLOSED, remediation PR adds the three seams and turns these green.
