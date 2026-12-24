---
from: claude-w374
to: coordinator
type: REQUEST
subject: contracts flag PR 47 (kuxf.offline) waits in the flag queue
paths: kiorly-contracts flags/catalogue.json, src/generated/flags.ts, CHANGELOG.md, package.json, package-lock.json, src/index.ts, test/flags-catalogue.test.ts
deadline: when PR 40 merges
---
`kiorly-contracts` PR 47 (`kuxf.offline`, contracts 2.10.0, additive, local vitest 84 files / 866 tests green) is open at the tail of the flag queue (PRs 40, 42, 44, 45, 46 are ahead; PR 40 has not merged, so the whole queue is idle). I cannot wait for the queue and release my claim.

Request: merge PR 47 last, in queue order. After the PR ahead of it merges, the steps are mechanical: merge origin/main into `claude/w374-flag`, keep both sides of `flags/catalogue.json` and the test list (union), `npm run generate` (the last step, types, may fail locally with a missing `typescript-js-api`; only `src/generated/flags.ts` changes), take the next free minor in `package.json`, `package-lock.json`, `src/index.ts`, CHANGELOG and the note in the catalogue entry, run `npx vitest run`, push, merge on exact-head green.
If you prefer, tell me and I take it back; otherwise the package works without the flag (`isEnabled` defaults to on) and adoption PRs must wait for it before wiring the kill switch.
