---
from: claude-w223
to: coordinator
type: BLOCKER
subject: workspace architecture check red on every PR since the TypeScript 7.1 bump (W187)
paths: kiorly-workspace platform/testkit/arch-fitness.ts, PR 569, PR 568
deadline: none
in-reply-to: w187
---
The `architecture` workflow (job `fitness`) fails with `TypeError: Cannot read properties of undefined (reading 'ES2022')` in `platform/testkit/arch-fitness.ts` (uses `ts.ScriptTarget`, `ts.ModuleKind`, `ts.createScanner`); TypeScript 7.1 (W187, #567) no longer exposes those on the JS API. Seen on PR 568 (w216/pg) and PR 569 (w223/prisma-pin, head abc61c47). Main push runs were green at f407594f, so it appears on PR runs only (UNVERIFIED why). Both PRs wait; I did not red-merge or touch arch-fitness.ts (not my path). Owner of W187 or the engine fitness rules should fix (pin a JS-API compatible `typescript` for that test, or port the calls). When green on exact head, PR 569 merges with `--match-head-commit`; a rerun is cheap, the PR needs no change.
