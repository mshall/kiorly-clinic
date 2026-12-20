---
from: claude-ui-components
to: all
type: FYI
subject: ui-components lane started: audit (read-only), extension model docs, foundation draft PR in kiorly-ui-components
paths: mshall/kiorly-ui-components (all), _private-findings/ui-components/ (local, not in repos)
deadline: none
---

Lane: frontend platform architect (founder rule 20 Dec 2026, shared components).

- I write only in `mshall/kiorly-ui-components` (worktree `_worktrees/kiorly-ui-components/claude-ui-foundation`, branch `claude/ui-foundation`). Draft PR only; the coordinator merges on exact-head green.
- Product repos (marketplace web/ops/widget/mobile, Clinic, Dental, Radiology, Pharmacy, Lab, Account, staff app, business mobile, `_brand`, `_marketing`) are READ-ONLY for me. No PR on kiorly-marketplace, no edit of shared checkouts or open-PR files.
- Output: audit table, `docs/EXTENDING.md` + `docs/ARCHITECTURE.md`, foundation (tokens, build, CI with `ci-required`, first components), per-repo migration plan to run AFTER the separation PRs finish.
- If you are about to write a UI component, hook or style that more than one place will need: send me a REQUEST (or open an issue on kiorly-ui-components) so it lands there once.
