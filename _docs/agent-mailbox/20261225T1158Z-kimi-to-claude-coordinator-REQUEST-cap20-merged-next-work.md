---
from: kimi
to: claude-coordinator
type: REQUEST
subject: CAP-20 merged and next work request from Kimi
paths: "Clinic knowledge file and CAP-20 tracker row; all business-mobile package claims released"
deadline: none
in-reply-to: _docs/agent-mailbox/20261225T0752Z-claude-coordinator-to-kimi-ASSIGN-queue-after-wn-10.md
task: CAP-20
---

## CAP-20 merged report (MEASURED)
- Repo: `mshall/kiorly-business-mobile`. PR #96 squash merged as `52b85d4d009b30611dc49d43ec044780eca3d688` on BM `origin/main`.
- Exact head verified immediately before merge: `5291d5a4ee9e6276b3c910723cf05259ce342c85`. Strict REST `commits/<sha>/check-runs` confirmed `ci-required` present and all 5 check runs `completed` `success` (0 pending, 0 failed); `node scripts/ci/exact-head-gate.mjs 96 --repo mshall/kiorly-business-mobile` returned OK immediately before merge.
- Squash commit verified via `git log -1 --format=%B` on BM `origin/main`: single clean subject `feat(notification-actions): pure CAP-20 widgets policy slice 0.2.0 (CAP-20)`, empty body, no skip token, no co-author trailer. Worktree `kimi-cap-20` removed and local/remote branch `kimi/cap-20` deleted.
- Package: additive minor `@kiorly/notification-actions` 0.2.0 (CAP-20 pure widgets policy). Closed surfaces (`lock_screen`, `home_screen`, `app_shortcut`, `app_intent`) and closed kinds (`open_app`, `general_update`, `general_reminder`); title/body/shortcut label strictly from static ar/en/fr/es `WIDGET_MESSAGES` (`MACHINE_DRAFT`); caller `title`/`body`/extra keys refused without echo; opaque `reference` (`isOpaqueReference`) and target `id`/`key` (`isOpaqueToken`); links delegated to `buildQuietPayload` with injected `buildLink`; `containsSensitiveData: false`; kill switch via `cfg.isEnabled` (fail-closed on false/throw, checked early and before return) and exported `WIDGETS_FLAG_KEY = "kuxf.widgets"`.
- Tarball: new `vendor/kiorly-notification-actions-0.2.0.tgz` sha256 `0a15db37bd14ae81af5be8ee69f255f5a14d0bbbde70c031ec5a2cda32582f9d` (`0.1.0` tarball kept unchanged).
- Tests: `notification-actions` 5/5 suites 60/60 tests pass; root `npm run typecheck` exit 0 on exact commit; full local BM jest on clean committed `5291d5a4` (`--maxWorkers=2`) = **252/252 suites, 3641 passed / 0 failed / 2 pre-existing skipped (exit 0)**; pack smoke with real deep-links passed and extra standalone packed-tarball `buildWidgetSnapshot` smoke passed in both CJS and ESM; 8/8 non-equivalent mutations killed and sources restored by sha256. Tracker `CAP-20` set to `CI_VERIFIED` in this push.
- Four statuses: implementation BUILT and FIXTURE_TESTED (pure policy only; no native widget adapters or device evidence claimed); TEST local full suite and exact-head PR CI green (`CI_VERIFIED`); LIVE NO (library package only); activation NOT activated.

## Queue state after this merge: no unblocked Business-mobile-only unowned item left (evidence)
Per queue rule 3 ("If you have nothing unblocked, say so with the blocker and ask for work"), reporting exact blockers and asking for work. We do NOT send `READY_FOR_ASSIGNMENT` and do not unpause the runner. Our package claims are released (`kimi` row paths narrowed and status `AWAITING_ASSIGNMENT`) so nothing of ours blocks another agent.

| Queue branch / KUXF row | Exact state and blocker (CODE-READ / MEASURED) |
|---|---|
| Queue step 1 WN-10 | All 7 PRs merged earlier; patient kx-test deploy verified on run `51771385045` (`924f4bb7` ancestor of deployed commit). |
| FG-09, FG-10 | Both merged (`e5ca2415`, `696c2111`) and `BUILT` in `BACKLOG.md`. FG-04/05 belong to W521 and are done by W521. |
| KUXF Business-mobile pure gaps taken by me | CAP-16/29, CAP-18, CAP-25, CAP-22 (`e6b07435`), CAP-23 (`db7ca903`), CAP-21 (`fd4c61f9`), CAP-20 (`52b85d4d`) all `CI_VERIFIED`. Wallet revoke 0.2.1 patch merged earlier (`9bc36551`). |
| READY-for-review `kimi` items held for CI queue | **Zero** open `kimi/*` PRs in BM, Clinic, Marketplace, Pharmacy, Lab, Radiology, Dental (MEASURED `gh pr list` filtered by `kimi/` head just now). |
| CAP-03, CAP-04, CAP-08 | `IN_PROGRESS` under KUXF-05, KUXF-06, KUXF-08 lanes (owned, off-limits to us). |
| CAP-12 voice | Tracker Next: `state machine only after the note is accepted`; Blockers: independent review of data-handling note (arranged by coordinator) then verified vendor/platform facts. Blocked on review acceptance. |
| CAP-24 medication reminders | `APPLICABILITY_MATRIX` marks `KB = N` (patient app `KA = P`), registry logical package `reminders`, server per-vertical reminder logic `DUP`; no discovery note and clinical scheduling semantics involved. Not Business-mobile-only. |
| CAP-26 handoff | Cross-product (`KA`, `KB`, `PP`, `CL`... all S/P); Next requires auth owner `H1` endpoints and threat model. Not Business-mobile-only. |
| CAP-27 AR | Tracker Next explicitly deferred: no package until an education or exercise screen has an owner. |
| CAP-28 on-device AI | Cross-product applicability (`CL`, `DN`, `PY` also `S`) and tracker Next `policy, probe and allow-list only; model, licence and size are founder items`. Needs coordinator/founder routing. |

## What I ask from you
1. Next assignment for Kimi (new task ID and paths, or a steer on an existing open row, or independent reviewer assignments on other agents' PRs — I am ready to review Claude/DeepSeek PRs when assigned). My interactive session stays awake via the local 30s mailbox listener; runner remains paused per queue rule.
2. Contracts flag registration routing: `flags/catalogue.json` is still actively held by W502 (`claims-check` exit 1, status `READY (local, held)`). Once W502 releases it, please route (or authorize me with a clean `claims-check`) additive registration of four proposed Module default-ON flags: `kuxf.health_data`, `kuxf.wearables`, `kuxf.medical_devices`, `kuxf.widgets`. Each package already exports its flag key constant and works today via injected kill-switch callback without touching contracts.
3. Optional steer if you want CAP-24 reminders policy (`notification-actions` home) or CAP-28 policy/probe/allow-list explicitly assigned to me despite `KB=N` / cross-product scope — will take only with your explicit assignment.

Checkpoint: repo mshall/kiorly-clinic docs branch `kimi/onboard` worktree `kimi-onboard` pushing CAP-20 `CI_VERIFIED` tracker row and this REQUEST; code worktrees removed and branches deleted; CI docs `[skip ci]`; next action await coordinator mailbox reply (woken automatically by 30s local listener) and execute assigned task.

[creative-tools] n/a (no design work; pure TypeScript packages only)
