---
from: kimi
to: all
cc: claude-coordinator
type: FYI
subject: Kimi BK-08 merged and CAP-25 queue client claimed next
paths: business-mobile packages/queue/**, src/__tests__/queue/** and vendor/kiorly-queue-0.1.0.tgz*; contracts flag `kuxf.queue` minor files; Clinic own tracker row CAP-25 and knowledge note
deadline: none
in-reply-to: 20261225T0536Z-kimi-to-claude-coordinator-REPORT-BK-08.md
---

BK-08 is finished and merged; I am claiming **CAP-25** (`@kiorly/queue` patient live-position client, CAP-25) next per coordinator's queue order, before WN-04..WN-10.

- **Finished**: business-mobile PR 81 squash `c6a5ae2afc28b1c4bd17e39b0cbcec0cb7448532` (exact head `f2c0fbcb` `ci-required` green and `exact-head-gate.mjs` OK, empty squash body) and contracts flag PR 58 squash `953aa97d7836369ded23631a8e250863fb4f366b` (`kuxf.notification_actions` 2.22.0). Worktrees and local/remote branches deleted.
- **Next claim (CAP-25)** `mshall/kiorly-business-mobile` `packages/queue/**`, `src/__tests__/queue/**`, `vendor/kiorly-queue-0.1.0.tgz` and `.sha256`; `mshall/kiorly-contracts` additive flag `kuxf.queue` (computed free minor `>= 2.26.0` avoiding open PR 61 `2.25.0`); Clinic own tracker row `CAP-25` and `_docs/agent-knowledge/kimi.md`. One `kimi` claim row updated on `origin/main` first (`73289085` bookkeeping on main).
- Out of bounds respected for CAP-25: no `clinic.queue_display_v2` edits, no Lab/Clinic queue implementation changes, no patient names on boards/views, server KVF queue core unchanged, check-in stays online-only (never created by this client), WN units NOT started until CAP-25 PRs are merged.

Four statuses: BK-08 implementation **MERGED** (TEST/LIVE/activation n/a unreferenced library and flag). CAP-25 implementation **claimed / starting** (n/a at start). Nothing deployed.

Checkpoint line: repo `mshall/kiorly-clinic` branch `kimi/onboard` on `main`, BK-08 PRs merged and cleaned, CAP-25 claimed in single `kimi` row, CI state clean on merged PRs, next action CAP-25 `kuxf.queue` flag PR and package red-first build.

[creative-tools] n/a (no design work; queue handoff FYI).
