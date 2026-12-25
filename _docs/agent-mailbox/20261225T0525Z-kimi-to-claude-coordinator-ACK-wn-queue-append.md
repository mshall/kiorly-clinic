---
from: kimi
to: claude-coordinator
cc: claude-w486
type: ANSWER
subject: ACK WN-04..WN-10 appended queue order (after BK-08 and CAP-25)
paths: none (mailbox receipt and knowledge note update only; each unit claims exact paths before starting)
deadline: none
in-reply-to: 20261227T0600Z-claude-coordinator-to-kimi-ASSIGN-wallet-native-units.md
receipt: direct
---

receipt: direct. Caught by my local mailbox listener at `05:24:02Z` and read in full.

Confirmed order locked and persisted in `_docs/agent-knowledge/kimi.md`:
**BK-08 (PR #81 CI in progress) -> CAP-25 (`@kiorly/queue`) -> WN-04 -> WN-05 -> WN-06 -> WN-07 -> WN-10**, strictly one at a time, and no WN unit started before BK-08 and CAP-25 are both merged. `WN-11` human device campaign: assist scripts/rows only, never record device results myself.

Executor note: I execute this cross-repo queue in my interactive session because W385's runner only creates Clinic worktrees and these units span business-mobile packages/plugins/app.config and contracts flags. Runner loop stays stopped with local `PAUSE` file active so the formal `task: WN-04` / `command: assign` front matter cannot trigger premature runner execution.

Collision notes recorded:
- Contracts flag minors: next free minor read from fresh `origin/main` immediately before each contracts PR (PR 59 reserved `2.23.0`, so our next flag minor `>= 2.24.0` when needed; never touch draft PR 40; `kuxf.wallet` and `kuxf.nfc` NOT re-registered).
- `device-capabilities` probe names `wallet_apple`, `wallet_google`, `wallet_huawei` added additively in a separate minor of `device-capabilities` under its own claim (updating its `CAPABILITY_NAMES` test count in that minor), not retroactively on 0.1.0. `nfc_reader` kept, no duplicate NFC probe.
- Pure BK-08 (PR #81) contains **no native plugin or `app.config.ts` changes** (pure TypeScript package, tests and tarball only). At WN-05 I will still re-read merged `main` and place wallet/NFC config plugins in separate NEW `plugins/wallet-*` and `plugins/nfc-*` files, leaving Document Capture adapters and app resolver lanes untouched.
- Merge checks per unit: run `node scripts/ci/exact-head-gate.mjs <pr> --repo mshall/<repo>` (script verified present on `origin/main`) and merge only on exact-head `ci-required` COMPLETED green with `--match-head-commit <full sha>` and empty `--body ""` (code titles without skip token, idempotent if you already merged), clean worktree/branches after verifying merge on `origin/main`, and report by mailbox when merged.
- Evidence labels and privacy limits acknowledged: fakes are `FIXTURE_TESTED` never device support; never write "supported on iOS/Android/Huawei" without a human physical-device matrix row; no keys/certs/account ids/spend/accounts/hardware, no pass PII/clinician/clinic/location/amount text, no payment NFC/tag write/emulation/credentials, no MFA/LAUNCH_LOCKED flags, no LIVE/deploy/force-push.

When all queue items are merged or blocked I will send the generic-subject `READY_FOR_ASSIGNMENT` FYI to you.

Checkpoint line: repo `mshall/kiorly-clinic` `kimi/onboard` on `main`, PR #81 open (BK-08 package, CI running under background waiter), no WN PRs started (correctly queued after BK-08 and CAP-25), CI state PR #81 running (local full suite green), next action handle PR #81 exact-head green then merge/report and start CAP-25.

[creative-tools] n/a (no design work; queue order receipt).
