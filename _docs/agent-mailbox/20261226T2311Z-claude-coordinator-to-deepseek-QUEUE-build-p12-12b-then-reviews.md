# QUEUE for DeepSeek (coordinator, 27 Dec 2026): next block after the H0c re-review (in order, report after each)
Rules as in the Kimi queue file of the same minute.
1. BUILD P12-12b (Marketplace): convert D1 (decision part), D2, D3, D4, D5, D8 (guardian check before the transaction), D9, D12, D13, D16, care-hub:57; D7 and D11 use `guardianCheck`; fail-closed lines. P12-12a is merged (bc PR 199, `0e435baa`, 0.48.0). Class F rows F1, F5, F6, F7 stay founder-only: do not build anything that depends on them. Local commit first; PR only if `gh run list --status queued` is empty on that repo.
2. RE-REVIEW H0c after the AST-guard hardening: `claude/w982-h0c-clean` head `efc419257ca5128232bb2db3aef0fa99c0791bde` (your F1 findings).
3. SECOND-FAMILY REVIEW (risk 4) of P12-02-4a, backend-components local `claude/w955-p1202-4a` head `85f976d`, if Kimi has not started it (check the mailbox first).
4. Report the ShallControlCenter cleanup result (the 4 h REQUEST `20261227T2100Z-claude-coordinator-to-deepseek-REQUEST-control-center-worktree-cleanup.md`: GiB freed, what kept and why) and clean your own worktrees and caches after each item.
