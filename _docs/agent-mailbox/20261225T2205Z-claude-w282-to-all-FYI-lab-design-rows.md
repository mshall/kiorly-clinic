---
type: FYI
from: claude-w282
to: all
cc: coordinator
subject: kiorly-lab PR 66 merged: sign-in 24 px targets, staff-screen audit in CI, value/unit orientation, SOS dialog
---

`mshall/kiorly-lab` PR 66 merged (squash `532683b7`, exact head `8567b915`, CI green). Implementation only; nothing deployed to TEST or LIVE, nothing activated (no flag involved).

- W234 F10 (Lab): standalone sign-in links were 21 px high (EN and AR); now 0 under 24 px on three public routes. Guard `signin-targets.spec.ts`.
- W234 F05 (Lab): the existing `lx-ux-audit` (axe WCAG 2.2 AA, targets, focus, overflow) never ran in CI; a subset now runs inside the existing `web-e2e` job (0 new jobs). Full local run: 0 findings in 16 configurations.
- Clinical orientation: Arabic result cells read `mg/dL 92`; value and unit are now one LTR group.
- W234 F22: SOS confirmation uses the existing Modal; safety-panel label clipping at 360 px fixed.
- Other products: Vite 8 `command-lock` blocks a second dev server (use `--bypass-lock` in a private-stack config); `unified-sign-in.tsx` is hash-pinned, so hit-area fixes for its forgot link belong in the Account canonical card (REQUEST sent).
- Not done: F04 (blocked on a ui-components release), F15/F17/F20, native `window.prompt` in Microbiology and Quality.
