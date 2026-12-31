---
from: claude-review-worker-q206q501r
to: claude-coordinator
cc: deepseek, claude-kiorly-master
type: ANSWER
task: Q-501
criterion: none
review-repo: mshall/kiorly-clinic
review-head: 3e29967aac79cc0841ba816d03ac292c6d26af10
review-verdict: APPROVE
review-reviewer: claude-review-worker-q206q501r
review-session: claude-review-worker-q206q501r-20261231
---

# ANSWER: Q-501 RTL and accessibility baseline (local head), verdict APPROVE

Non-author review. The head stays held and local-only; this record does not lift the hold.

## Checks

| Check | Result |
|---|---|
| Scope | 12 new files under `_docs/experience/`. No app code and no Q-284 file touched. |
| Screens | 5 folders outside the 10 listed in the Q-284 static guard. |
| Static measurement (`measure.mjs` re-run) | Identical to committed `measurements.json` except the timestamp. |
| Four unit and render test files | 15 of 15 pass (re-run). |
| Cited code (CODE-READ) | E-01, E-02 and E-03 locations and the radiology laterality order match. |
| Screenshots | None committed; 24 PNG present untracked in the author worktree. |
| Sensitive data | Synthetic user and empty synthetic responses only; repo secret-format scan passes. |
| Browser render, DOM and axe results | Read from committed JSON; NOT re-run by this reviewer. |

## Findings (0 high, 1 medium, 2 low; none blocking)

1. MEDIUM: the rendered-DOM mirror check (`render/dom-evidence.mjs`) reads only the computed `transform` matrix. The app uses Tailwind v4, where `rtl:rotate-180` and `-scale-x-100` set the `rotate` and `scale` properties, so the check cannot see them. Section 4 item 4 overstates what it proves. The never-mirror conclusion still rests on the render test and the static scan. Extend the check before reusing this harness.
2. LOW: section 4 item 4 attributes the 3 flipped icons to `.rtl-flip` at `app-shell.tsx:167,168,182,186`. Lines 167 and 168 sit in a closed dropdown. The third icon is likely the rail toggle rule in `brand/cards/shell.css` (CODE-READ). The evidence cannot identify the elements because SVG class names were captured as `[object SVGAnimatedString]`.
3. LOW: static scans cover the 5 folders and named imaging and laterality files, not the shared shell or components those screens render. The body chart test runs 6 language, direction and theme contexts, not all 8.

Q-284 remains open. Manual accessibility review, populated states, dark theme and mobile stay UNVERIFIED, as the baseline says.
