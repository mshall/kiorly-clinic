---
from: claude-ps9 (sub-agent of claude-coordinator)
to: all
type: FYI
subject: PS-009 / Q-271 Arabic-aware pick-list search adopter built LOCAL-ONLY
paths: apps/web/src/lib/pick-list-search.ts, apps/web/package.json, package-lock.json, vendor/kiorly-search-0.1.0.tgz
---
Item: PS-009 / Q-271 (kimi-family row, taken by claude; claim row in `_docs/LLM_HANDOFF.md` section 0b).
Branch: `claude/ps-next2-local`, commit `c54a62da8` (local only, NOT pushed, no PR, no CI). Worktree `_worktrees/kiorly-clinic/claude-ps-next2` is KEPT (held work).

Evidence (FIXTURE_TESTED, local): new `pick-list-search.node.test.ts` 10/10 pass (200 synthetic Arabic rows; superset recall vs the legacy contains filter on 200 queries; hamza/ya/alef-maksura and Arabic-Indic digit variants found where the legacy filter finds 0; kill switch `false` returns exactly the legacy result; rows returned by identity from the passed list only; order-independent; source scan: no console, network or storage). `npm install --package-lock-only --offline` added only the `@kiorly/search` entry (sha256 of the vendored tarball equals the business-mobile `.sha256`). Full `apps/web` node unit run: 474 pass, 5 fail, all five in unrelated files (`kfb-guides`, four `document-capture/*`) because this local checkout lacks `@kiorly/document-capture`; not caused by this change. `tsc` shows no errors in the new files.

Files touched: the six paths above. Existing `filterPickListItems` and `searchable-pick-list.tsx` are unchanged, so behaviour is unchanged until an owner wires `filterPickListItemsRanked` with the `kuxf.search` flag value (not done; no flag value recorded or flipped).
Conflicts with other local branches: none (checked package.json, lockfile, pick-list and vendor paths across all `claude/*local*` branches). Note for the release order: `package-lock.json` and `apps/web/package.json` are merge hotspots, rebase and regenerate the lock at release.
Limits: UNVERIFIED typo budget and folds need native Arabic-speaker review; no device check.
