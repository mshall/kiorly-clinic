# AH-C2 P12-01: W1 call-site inventory refresh at current Marketplace and locked platform refs (Kimi, 27 Dec 2026)

Coordinator assignment: Wave 6 item 1 (`_docs/agent-mailbox/20261227T0510Z-claude-coordinator-to-kimi-QUEUE-wave-6.md`). Deliverable form chosen and declared in Wave 6 order-taken FYI: **Clinic `_docs` note** (docs only, no Marketplace code PR or CI spend).
Labels: **STATIC** / **CODE-READ** (source and committed JSON read; scanner executed on local checkouts), **PROPOSAL** (port dispositions carried from the reviewed G2 mapping), **UNVERIFIED** (runtime reach not re-measured here — T-A8 runtime floor measured separately by Kimi today at 16 / 31 / 29 non-owned relations). Nothing deployed, flagged, or activated. No secret, no patient data, no private-product name.

- Headline relation: `MessageLog` (P12-01 task row); full scope: the **17 modules** reaching the **19 W1 models** (all 19 verified `db: PLATFORM` in `table-database-map.json` at the pinned Marketplace commit).
- Exact pins read (both detached, clean `git status` before and after; read-only scan):
  - Marketplace `mshall/kiorly-marketplace` **`47060b7c961ea915698b206e199533e630b67f8a`** (`origin/main` at run time; `libs.lock.json` platform pin `0.50.0`).
  - Platform library `mshall/kiorly-backend-components` **`0c368e8c653eee90b98b85b31a17c6c16ec17b1a`** (`0.50.0`, exact `libs.lock.json` `platform.ref` at that Marketplace commit — the platform code the Marketplace process actually embeds today). Note Marketplace PR 642 (open, unmerged) proposes moving this pin to `1d9c2d53` (`0.61.0`); that pin is not what `main` mounts yet, so the locked pin is primary here.
- **Method — reuse, no parser copy.** `_docs/agent-onboarding/evidence/p12-01-w1-callsites-current.mjs` runs DeepSeek's existing committed scanner `_docs/separation/tools/ah-c2-p12-01-w1-callsites.mjs` (blob `3d77354b1fe5d0eef89fcb789226a7bad83b92ed`) unmodified as a child process into a temp file, then assigns dispositions with group-signature rules (`repo|file|direct|model|op|kind` or `repo|file|other|kind|detail`, paired by ascending line). A multi-coverage group is additionally line-locked so a shifted group is refused instead of mispaired; unused rules fail the run (`staleRules`). DeepSeek's original pinned snapshot files (MP `0b860deb` / platform `e1b680de`, 0.34.0) were NOT overwritten. Files placed under `_docs/agent-onboarding/evidence/` because `_docs/separation` has an active broad W596 claim (`claims-check` CLEAN on all 6 files, claim row in `_docs/LLM_HANDOFF.md` section 0b).
- Machine evidence: `_docs/agent-onboarding/evidence/P12-01-w1-callsites-current-2026-12-27.json` (all 191 direct and 47 other sites with exact current line numbers and dispositions, plus `fileSummary` and `messageLogSites`); deterministic JSON with no wall-clock field (two runs compared byte-identical). Unit tests `_docs/agent-onboarding/evidence/p12-01-w1-callsites-current.test.mjs`: **5/5 PASS** (`node --test`).

## 1. Answer at the current pins

| Question | Current value | Delta vs DeepSeek baseline (MP `0b860deb`, platform `e1b680de` 0.34.0) | Label |
|---|---|---|---|
| Modules reaching W1 models (17-module list) | **17** (all 17 have direct sites) | unchanged (17/17) | STATIC |
| W1 models reached / total 19 `db: PLATFORM` | **19** | unchanged | STATIC |
| Direct Prisma delegate sites | **191 in 30 files: 100 read, 91 write** | **0 count drift** (baseline 191 / 100 / 91 / 30 files) | STATIC |
| Raw-SQL W1 sites | **0** (37 module files contain some raw SQL; 0 name a W1 model/table in raw call text) | raw SQL W1 sites unchanged 0; files containing raw SQL 37 vs 36 (+1 non-W1 raw file) | STATIC lower bound |
| Other W1-relevant call sites | **47** (11 send, plus inbound/hub-state/lib-call; exact per-kind split in tables below) | total 47 and send 11 unchanged | STATIC |
| Uncategorised sites | **0 of 238** (`ok: true`, `staleRules: 0`, script exit 0) | 0 uncategorised (achieved here by explicit group remapping after verifying 162/162 site-signature groups and per-group sizes are identical; 3 multi-coverage groups all sit on unchanged lines) | STATIC |
| Covered by `notify.send` today | **4 sites** (all 4 `engagement.notify` callers, listed in section 2; **0 direct delegate sites**) | unchanged: 4 of 11 send sites covered as written | STATIC |
| Covered by a G2 `comms-owner` op | **26 sites (24 direct + 2 other/lib)** — `messageStatus` 6 (4 plain + 2 `dedupeKeyPrefix`), `getPreferences` 5 (4 plain + 1 library step), `setPreference` 5 (4 plain + 1 STOP keyword source), `countRecent` 3, `markRead` 2, `marketingSentSince` 2, `requeueFailed` 2 (1 LAB_RESULT_RELEASED prefix + 1 owner delivery), `listInApp` 1 | same totals as baseline (26 sites: 24 direct + 2 other) | STATIC |
| Owner-only (`owner`) | **173 sites (145 direct + 28 other)** | unchanged (173) | STATIC |
| Not covered by `notify.send` or any G2 op (`gap`) | **35 sites (22 direct + 13 other)** — full 35-row list in tables below | unchanged count (35); see targets below | STATIC |

**Line-shift detail (the 13 lines that moved).** Re-running the old script unmodified produced `drift: []` on totals and flagged 13 sites as uncategorised purely because its `FILE_RULES` keys are old line numbers. Those 13 current lines are in `channels/whatsapp-booking.service.ts` (4 sites: `NotificationPreference.upsert` now line 90, `hub.onInbound` line 48, `hub.send` line 51, `suppression.add` line 88), `continuity/recall.service.ts` (`engagement.notify` now line 144), `growth/lifecycle/lifecycle-state.service.ts` (`DeviceToken.findFirst` now line 29) and `growth/lifecycle/send-gate.service.ts` (7 sites: `NotificationPreference.findUnique` 52, `Message.findUnique` 65 and 111, `engagement.activeDevices` 53, `engagement.marketingSentSince` 57, `engagement.notify` 95, `suppression.isSuppressed` 56). Every one was checked in current source and matched its old group rule. Limitation unchanged from baseline: call sites are pattern-matched over source text (lower bound for dynamic `ModuleRef`/string-built member access and variable-held raw table names), and library calls (`lib-call`) are receiver-name heuristics documented in the baseline note.

## 2. `MessageLog` specifically, sends, and gaps

- **Direct `MessageLog` Prisma delegate calls (`messageLog` accessor):**
  - In Marketplace `apps/api/src` non-spec sources: **0** (whole-directory `grep '\.messageLog\s*\.'` = 0 hits, not limited to the 17 modules).
  - In platform `src/` non-spec sources: **23** (10 read, 13 write), ALL inside the 17 modules and ALL disposition **`owner`**:
    - `messaging/messaging.hub.ts` — 17 sites (6 read: findFirst 3, findMany 1, findUnique 1, groupBy 1; 11 write: create 2, deleteMany 1, update 7, updateMany 1)
    - `comms/comms.service.ts` — 2 (`findMany` x2, read).
    - `comms/web-push.sender.ts` — 2 (`create` x2, write).
    - `messaging/dev-messaging.controller.ts` — 2 (`findUnique` x2, read — owner dev endpoints).
  - So no Marketplace business module directly reads or writes `MessageLog` via Prisma delegate; Marketplace reaches message rows via hub sends (`notify.send` candidates), `engagement` library calls, and `Message` / `Communication` / `NotificationPreference` / `CommunicationSuppression` delegates covered by the 35 gap sites and 26 G2 sites.
- **The 11 send sites (which `notify.send` covers):**
  - Covered by `notify.send` (**4**): `mp` `continuity/recall.service.ts:144`, `growth/lifecycle/lifecycle-admin.controller.ts:113`, `growth/lifecycle/send-gate.service.ts:95`, `patient-trust/patient-notice.service.ts:103` — all four are `engagement.notify` calls.
  - Send sites NOT covered by `notify.send` as written (**7** = 3 `gap` + 4 `owner`): 3 `gap` sends in Marketplace are `whatsapp-booking.service.ts:51` (`hub.send` conversational WhatsApp, target `send-whatsapp-conversational`), `link-notification.service.ts:61` (`hub.send` raw lock-screen push, not a `TEMPLATES` kind), and `partner-leads/lead-alerts.service.ts:143` (`notifier.service.dispatch` lead alert — `OPS_LEAD_ALERT` template exists so it is a `notify.send` candidate, but staff preference store differs). The other 4 send calls are `owner` pipeline/test/adapter sends in platform (`comms.service.ts:267`, `dev-samples.controller.ts:40`, `messaging-ops.service.ts:116`, `notification.bridge.ts:37`).
- **Gap breakdown (35 sites = 22 direct + 13 other, MEASURED from generated per-target table below):** device registry **11** (`device-registry-read` 8 + `device-registry-write` 3, `DeviceToken`), suppression **13** (`suppression-read/write` 5, `suppression-admin-write` 2, `suppression-admin-read` 2, `suppression-write` 2, `suppression-read` 2), `provider-otp` **3** (`ProviderOtp`), and other single targets **8** (`owner-read-comms-template`, `cancelBookingMessages`, `inbound-receive` `hub.receive` and `hub.onInbound` (2), `send-whatsapp-conversational`, `send-lead-alert`, `send-push-lock-screen`, `delivery-guard` — 8 sites). Sum 11 + 13 + 3 + 8 = 35.
- **Bottom line for P12-02 (PROPOSAL unchanged from baseline, still valid at current pins):** `notify.send` alone covers 4 send sites and G2 `comms-owner` ops cover 26 sites; closing the remaining 35 gap sites (suppression, `DeviceToken`, `ProviderOtp`, 3 non-template sends, inbound, template read, cancel, delivery guard) is required alongside owner pipeline handling before W1 acceptance ("rows added to the W1 tables on the Marketplace database: 0" / 0 W1 reach from Marketplace callers) can hold. Static dispositions are a plan input, not runtime proof.

## 3. Reproduce (read-only)

Needs a Marketplace checkout and a backend-components checkout at the exact SHAs above (any local git worktrees at those commits), and this Clinic repo checkout (the script defaults `--engine` to `_docs/separation/tools/ah-c2-p12-01-w1-callsites.mjs` relative to itself).

```bash
node _docs/agent-onboarding/evidence/p12-01-w1-callsites-current.test.mjs   # 5 tests, all pass (or: node --test <path>)
node _docs/agent-onboarding/evidence/p12-01-w1-callsites-current.mjs --marketplace <mp checkout> --platform <bc checkout> --json /tmp/p12-01.json
```

Exit 0 means 0 uncategorised and 0 stale rules. Running twice on the same two checkouts produced byte-identical JSON (MEASURED with `cmp`).

## 4. Generated tables from the script (STATIC, per file and target)

### Per-file W1 call-site summary (STATIC)

| Repo | Module | File | Direct r | Direct w | Send | Inbound | Hub state | Lib call | Coverage (notify/g2/owner/gap) |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| mp | channels | `channels/channels.controller.ts` | 0 | 0 | 0 | 1 | 0 | 0 | 0/0/0/1 |
| mp | channels | `channels/whatsapp-booking.service.ts` | 0 | 1 | 1 | 1 | 0 | 1 | 0/1/0/3 |
| mp | continuity | `continuity/handoff.service.ts` | 2 | 1 | 0 | 0 | 0 | 1 | 0/4/0/0 |
| mp | continuity | `continuity/recall.service.ts` | 0 | 0 | 1 | 0 | 0 | 0 | 1/0/0/0 |
| mp | growth | `growth/lifecycle/lifecycle-admin.controller.ts` | 2 | 1 | 1 | 0 | 0 | 1 | 1/0/0/4 |
| mp | growth | `growth/lifecycle/lifecycle-state.service.ts` | 1 | 0 | 0 | 0 | 0 | 0 | 0/0/0/1 |
| mp | growth | `growth/lifecycle/send-gate.service.ts` | 3 | 0 | 1 | 0 | 0 | 3 | 1/4/0/2 |
| mp | partner-leads | `partner-leads/lead-alerts.service.ts` | 1 | 0 | 1 | 0 | 0 | 0 | 0/0/0/2 |
| mp | passport-v3-g4 | `passport-v3-g4/link-intent.service.ts` | 1 | 0 | 0 | 0 | 0 | 0 | 0/0/0/1 |
| mp | passport-v3-g4 | `passport-v3-g4/link-notification.service.ts` | 2 | 0 | 1 | 0 | 0 | 0 | 0/1/0/2 |
| mp | patient-trust | `patient-trust/patient-notice.service.ts` | 5 | 1 | 1 | 0 | 0 | 2 | 1/6/0/2 |
| pl | channel-config | `channel-config/dead-letter.service.ts` | 5 | 7 | 0 | 0 | 0 | 0 | 0/0/12/0 |
| pl | comms | `comms/comms-admin.service.ts` | 10 | 9 | 0 | 0 | 0 | 0 | 0/0/19/0 |
| pl | comms | `comms/comms.guard.ts` | 1 | 1 | 0 | 0 | 0 | 0 | 0/0/2/0 |
| pl | comms | `comms/comms.service.ts` | 21 | 22 | 1 | 3 | 1 | 0 | 0/0/48/0 |
| pl | comms | `comms/web-push.sender.ts` | 0 | 2 | 0 | 0 | 0 | 0 | 0/0/2/0 |
| pl | content-i18n | `content-i18n/content-i18n.service.ts` | 1 | 0 | 0 | 0 | 0 | 0 | 0/0/0/1 |
| pl | engagement | `engagement/dev-samples.controller.ts` | 0 | 0 | 1 | 0 | 0 | 0 | 0/0/1/0 |
| pl | engagement | `engagement/engagement.service.ts` | 10 | 10 | 0 | 0 | 0 | 2 | 0/5/11/6 |
| pl | messaging | `messaging/dev-messaging.controller.ts` | 2 | 0 | 0 | 2 | 4 | 0 | 0/0/8/0 |
| pl | messaging | `messaging/messaging-ops.service.ts` | 1 | 0 | 1 | 0 | 4 | 0 | 0/0/6/0 |
| pl | messaging | `messaging/messaging-webhook.controller.ts` | 0 | 0 | 0 | 2 | 1 | 0 | 0/0/3/0 |
| pl | messaging | `messaging/messaging.hub.ts` | 9 | 17 | 0 | 0 | 0 | 0 | 0/0/26/0 |
| pl | messaging | `messaging/notification.bridge.ts` | 0 | 0 | 1 | 0 | 0 | 0 | 0/0/1/0 |
| pl | messaging | `messaging/whatsapp/wa-store.ts` | 3 | 4 | 0 | 0 | 0 | 0 | 0/0/7/0 |
| pl | ops | `ops/control-center-customer-success.service.ts` | 7 | 0 | 0 | 0 | 0 | 0 | 0/0/7/0 |
| pl | ops | `ops/executive-dashboard.service.ts` | 1 | 0 | 0 | 0 | 0 | 0 | 0/0/1/0 |
| pl | ops | `ops/internal-dashboards.service.ts` | 3 | 0 | 0 | 0 | 0 | 0 | 0/0/3/0 |
| pl | ops | `ops/ops.controller.ts` | 0 | 0 | 0 | 0 | 4 | 1 | 0/0/5/0 |
| pl | passport-v2-g1 | `passport-v2-g1/hub/hub.service.ts` | 1 | 0 | 0 | 0 | 0 | 0 | 0/1/0/0 |
| pl | patient | `patient/consent/preference-centre.service.ts` | 1 | 3 | 0 | 0 | 0 | 2 | 0/4/0/2 |
| pl | patient | `patient/consent/suppression.service.ts` | 2 | 3 | 0 | 0 | 0 | 0 | 0/0/0/5 |
| pl | providers | `providers/providers.stores.ts` | 1 | 2 | 0 | 0 | 0 | 0 | 0/0/0/3 |
| pl | qualification | `qualification/qualification.service.ts` | 2 | 1 | 0 | 0 | 0 | 0 | 0/0/3/0 |
| pl | webhooks | `webhooks/webhook-inbox.store.ts` | 1 | 6 | 0 | 0 | 0 | 0 | 0/0/7/0 |
| pl | webhooks | `webhooks/webhooks.service.ts` | 1 | 0 | 0 | 0 | 0 | 0 | 0/0/1/0 |

### Direct sites covered by notify.send or needing G2 comms-owner ops (non-owner, non-gap listed fully below by target)

| Coverage | Count (direct) | Count (other) | Target |
|---|---:|---:|---|
| g2 | 3 | 0 | countRecent |
| g2 | 4 | 0 | getPreferences |
| g2 | 1 | 0 | getPreferences (library route step; alternative S5 unmount of passport-v2-g1) |
| g2 | 1 | 0 | listInApp |
| g2 | 1 | 1 | marketingSentSince |
| g2 | 2 | 0 | markRead |
| g2 | 4 | 0 | messageStatus |
| g2 | 2 | 0 | messageStatus (dedupeKeyPrefix) |
| g2 | 0 | 1 | requeueFailed (delivery happens in the owner) |
| g2 | 1 | 0 | requeueFailed (LAB_RESULT_RELEASED prefix) |
| g2 | 4 | 0 | setPreference |
| g2 | 1 | 0 | setPreference (source STOP_KEYWORD, enabled false) |
| notify | 0 | 4 | notify.send |

### Gap sites (not covered by notify.send or any G2 op; full list)

| # | Repo | File:line | Origin / model or kind | Op / detail | Target / reason |
|---:|---|---|---|---|---|
| 1 | mp | `channels/channels.controller.ts:44` | other inbound | hub.receive | inbound-receive (hub.receive writes MessageLog) |
| 2 | mp | `channels/whatsapp-booking.service.ts:48` | other inbound | hub.onInbound | inbound-receive (hub.onInbound) |
| 3 | mp | `channels/whatsapp-booking.service.ts:51` | other send | hub.send | send-whatsapp-conversational |
| 4 | mp | `channels/whatsapp-booking.service.ts:88` | other lib-call | suppression.add | suppression-write |
| 5 | mp | `growth/lifecycle/lifecycle-admin.controller.ts:100` | direct CommunicationSuppression | updateMany | suppression-admin-write |
| 6 | mp | `growth/lifecycle/lifecycle-admin.controller.ts:76` | direct CommunicationSuppression | findMany | suppression-admin-read |
| 7 | mp | `growth/lifecycle/lifecycle-admin.controller.ts:82` | other lib-call | suppression.add | suppression-admin-write |
| 8 | mp | `growth/lifecycle/lifecycle-admin.controller.ts:89` | direct CommunicationSuppression | findUnique | suppression-admin-read |
| 9 | mp | `growth/lifecycle/lifecycle-state.service.ts:29` | direct DeviceToken | findFirst | device-registry-read |
| 10 | mp | `growth/lifecycle/send-gate.service.ts:53` | other lib-call | engagement.activeDevices | device-registry-read |
| 11 | mp | `growth/lifecycle/send-gate.service.ts:56` | other lib-call | suppression.isSuppressed | suppression-read |
| 12 | mp | `partner-leads/lead-alerts.service.ts:143` | other send | notifier.service.dispatch | send-lead-alert (notify.send candidate: OPS_LEAD_ALERT template exists; staff preference store differs) |
| 13 | mp | `partner-leads/lead-alerts.service.ts:161` | direct DeviceToken | findMany | device-registry-read |
| 14 | mp | `passport-v3-g4/link-intent.service.ts:86` | direct DeviceToken | findFirst | device-registry-read |
| 15 | mp | `passport-v3-g4/link-notification.service.ts:59` | direct DeviceToken | findMany | device-registry-read |
| 16 | mp | `passport-v3-g4/link-notification.service.ts:61` | other send | hub.send | send-push-lock-screen (not a TEMPLATES kind, raw PUSH payload) |
| 17 | mp | `patient-trust/patient-notice.service.ts:35` | other lib-call | engagement.registerDeliveryGuard | delivery-guard (callback registered into the owner pipeline) |
| 18 | mp | `patient-trust/patient-notice.service.ts:97` | other lib-call | engagement.listDevices | device-registry-read |
| 19 | pl | `content-i18n/content-i18n.service.ts:74` | direct CommsTemplate | findFirst | owner-read-comms-template (module STAY-DI) |
| 20 | pl | `engagement/engagement.service.ts:272` | direct Message | updateMany | cancelBookingMessages (library write called by records module) |
| 21 | pl | `engagement/engagement.service.ts:280` | direct DeviceToken | findMany | device-registry-read |
| 22 | pl | `engagement/engagement.service.ts:286` | direct DeviceToken | upsert | device-registry-write |
| 23 | pl | `engagement/engagement.service.ts:292` | direct DeviceToken | findMany | device-registry-read |
| 24 | pl | `engagement/engagement.service.ts:293` | direct DeviceToken | updateMany | device-registry-write |
| 25 | pl | `engagement/engagement.service.ts:298` | direct DeviceToken | updateMany | device-registry-write |
| 26 | pl | `patient/consent/preference-centre.service.ts:63` | other lib-call | suppression.isSuppressed | suppression-read |
| 27 | pl | `patient/consent/preference-centre.service.ts:97` | other lib-call | suppression.liftOwnOptOut | suppression-write |
| 28 | pl | `patient/consent/suppression.service.ts:21` | direct CommunicationSuppression | upsert | suppression-read/write (no comms-owner op) |
| 29 | pl | `patient/consent/suppression.service.ts:29` | direct CommunicationSuppression | updateMany | suppression-read/write (no comms-owner op) |
| 30 | pl | `patient/consent/suppression.service.ts:40` | direct CommunicationSuppression | updateMany | suppression-read/write (no comms-owner op) |
| 31 | pl | `patient/consent/suppression.service.ts:47` | direct CommunicationSuppression | count | suppression-read/write (no comms-owner op) |
| 32 | pl | `patient/consent/suppression.service.ts:54` | direct CommunicationSuppression | count | suppression-read/write (no comms-owner op) |
| 33 | pl | `providers/providers.stores.ts:44` | direct ProviderOtp | create | provider-otp |
| 34 | pl | `providers/providers.stores.ts:45` | direct ProviderOtp | findUnique | provider-otp |
| 35 | pl | `providers/providers.stores.ts:46` | direct ProviderOtp | update | provider-otp |


## Five-status summary (this deliverable)
Implementation: COMPLETE (inventory script, tests, JSON and note committed on Clinic docs; no product code changed). Tests: FIXTURE_TESTED locally 5/5 + MEASURED real-tree run rc=0, deterministic `cmp` identical. Merged: pushed docs-only to Clinic main (SHA reported in FYI). TEST: UNVERIFIED (STATIC analysis only; runtime T-A8 reported separately). LIVE / activation: NO / NO.
