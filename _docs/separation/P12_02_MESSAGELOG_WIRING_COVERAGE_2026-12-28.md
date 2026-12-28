# P12-02 `MessageLog` wiring: what is covered on Marketplace main (Q-046)

Date: 28 Dec 2026. Author: cursor (queue row Q-046). Docs only: no code, no flag, no deploy.

## What this note is

The P12-02 row of `AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md` (line 119, Clinic `origin/main` `c2fc0139`) sets the acceptance for the Marketplace `MessageLog` wiring. This note checks five of its acceptance lines against Marketplace `origin/main` and says, for each one, whether merged code already covers it. Where a line is not fully covered, it gives a red-first test plan: the test file, the assertion that must fail first, and then the fix.

How it was read:

- Marketplace `origin/main` at `403f57df5decb80f683419192f510c699ab90c5d` (28 Dec 2026, PR 697), read with `git show` and `git grep` only. The platform pin on that commit is `@kiorly/platform` 0.81.0 (`libs.lock.json`, ref `2b30d90f`). Every `file:line` below is at `403f57df`.
- PR states read one at a time with `gh pr view` on 28 Dec 2026: 615 MERGED `ff7f80fd`; 630 MERGED `5cc14a0e`; 646 MERGED `2ffdc2c6`; 658 MERGED `2b994aa1`; 666 MERGED `9efec088`; 667 MERGED `7f24fec3`; 671 MERGED `39081db6`. PR 694 was OPEN when the note was first written (head `68480f62`); re-read after review it is **MERGED** (head `62ad2d0c`, merge commit `cd87a2e2`, 28 Dec 2026 02:46 UTC).
- Re-measured after review at Marketplace `origin/main` `cd87a2e23e5ccb1fbcbfa8bb77ef52484445f4ee` (the PR 694 merge; platform pin unchanged, `@kiorly/platform` 0.81.0 ref `2b30d90f`), with `git show` and `git grep` only. Between `403f57df` and `cd87a2e2` the only cited file that changed is `common/ports/direct-send.service.ts` (old `:97-103` is now `:130-136`, old `:123` is now `:156`, old `:137` is now `:170`); every other cited file, and everything under `apps/api/scripts`, `service-exclusions` and `service-profile`, is byte-identical (MEASURED, `git diff` empty). The table below keeps its `403f57df` line numbers; Line 1 and its plan also give the `cd87a2e2` facts.
- No test was run for this note. Every status is CODE-READ: the tests named as evidence exist on main, but this note did not execute them.

## The five acceptance lines (exact wording from the P12-02 row)

1. Notify path: "sends go through `notify`; log row written at the owner".
2. Channels route: "`/admin/messaging/channels` ... served by the owner (S5, module not mounted on the business process)".
3. Communications route: "`/admin/comms/communications` served by the owner (S5, module not mounted on the business process)".
4. Idempotency: "Same idempotency key twice = 1 row at the owner; rows added to the W1 tables on the Marketplace database: 0".
5. Consent and suppression: "consent and suppression parity fixture matrix: 0 differences (a suppressed recipient is never sent to)".

The row also asks for "`MessageLog` missing in 0 of 3 runs" and "6 comms probes 0 of 6 answer 5xx" (FIXTURE_TESTED then MEASURED-SCRATCH). Those are run measurements that can only start once lines 2 and 3 land, so they are out of this table and remain open.

## Coverage table

| Line | Status | Evidence (Marketplace `403f57df` unless stated) | Label |
|---|---|---|---|
| 1. Notify path: "sends go through `notify`; log row written at the owner" | PARTIAL | 11 of the 15 send sites in the swap plan (`P12_02_5A_5D_MARKETPLACE_SWAP_PLAN_2026-12-27.md` section 1) go through the owner port switch: `common/ports/direct-send.service.ts:97-103` (LOCAL or REMOTE) and `:123` (`notify.sendDirect` with the caller's key), used at `passport-v3-g4/link-notification.service.ts:68`, `availability/availability.service.ts:227`, `leads/lead-notifier.ts:41`, `ai-gateway/assistant/assistant.cost.service.ts:340`, `partner-leads/lead-alert-send-shim.ts:45` (PRs 646, 658, 666, 667); `common/ports/secure-send.service.ts:122` (`notify.sendSecure`) used at `leads/lead-reveal.service.ts:131` and `:213` (PR 671). Still calling the in-process hub directly: the 4 conversational WhatsApp sites `ai-gateway/assistant/assistant.orchestrator.ts:336`, `ai-gateway/assistant/assistant.router.ts:45` and `:90`, `channels/whatsapp-booking.service.ts:51` (the `-5b` slice, PR 694, OPEN at `403f57df`). At `cd87a2e2` (PR 694 merged) those four sites call `DirectSendService.send` with site `AI_ASSISTANT_REPLY` or `WA_BOOKING_REPLY` and a `directKey`: `assistant.orchestrator.ts:412` (LOCAL) and `:416` (REMOTE) for one outbound object built at `:408`, `assistant.router.ts:48` and `:100`, `whatsapp-booking.service.ts:66`; conversational sites go remote only when `WA_CONVERSATION_REMOTE` is exactly true as well (`direct-send.service.ts:126`, default OFF). One direct hub call is left outside the two wrappers: the fallback at `leads/lead-notifier.ts:41`, used only when `LeadNotifier` is built without `DirectSendService` (see the Line 1 plan). The owner port is used only when the op flag is on (default OFF); with the flag off the in-process hub still writes the `MessageLog` row on the Marketplace side, so "log row written at the owner" is wired but not active. PR 615 is only the platform pin bump. | CODE-READ |
| 2. "`/admin/messaging/channels` ... served by the owner (S5, module not mounted on the business process)" | OPEN | The P12-02 exclusion slot is empty: `service-exclusions/messaging.ts:8` returns `[]`. The kernel-owner route rules have no `admin/messaging/channels` entry: `scripts/gen-service-route-map.mjs:47-67`, pinned by `service-profile/kernel-owner-rules.unit.spec.ts:35`. None of PRs 615, 666, 667, 671 or 694 edits either file (694 file list read with `gh pr view --json files`; both files are unchanged at `cd87a2e2`). Design caveat: `MessagingHub` is imported by staying modules, so this needs a controller slice exclusion, not a root exclusion (design section 4.2). | CODE-READ |
| 3. "`/admin/comms/communications` served by the owner (S5, module not mounted on the business process)" | OPEN | Only the two audit-chain routes moved: rule `admin/comms/audit` at `scripts/gen-service-route-map.mjs:53`, whose comment at `:50` says "other admin/comms/* routes stay Marketplace". `service-profile/kernel-owner-rules.unit.spec.ts:62` asserts `/api/v1/admin/comms/costs` and `/api/v1/admin/comms/shadow-parity` do NOT go to the owner, and no exclusion slot names the comms module (`service-exclusions/messaging.ts:8` is empty). | CODE-READ |
| 4. "Same idempotency key twice = 1 row at the owner; rows added to the W1 tables on the Marketplace database: 0" | PARTIAL | Every routed site passes a stable key: `direct-send.service.ts:123`, `secure-send.service.ts:122`. `common/ports/secure-send.service.unit.spec.ts:397` replays one `sendSecure` key through the pinned owner handler and asserts one hub send (the owner's `MessageLog` writer is a mock). `availability/availability-launch-notices-direct.unit.spec.ts:250` checks a re-run reuses the same key against a fake owner map. `common/ports/direct-send.service.unit.spec.ts:160` checks an owner-down durable call is queued once by key. Missing: a same-key-twice test for `sendDirect` through the pinned owner handler that counts owner `MessageLog` writes, and any test that counts rows added to the Marketplace database (expected 0) when REMOTE. | CODE-READ |
| 5. "consent and suppression parity fixture matrix: 0 differences (a suppressed recipient is never sent to)" | PARTIAL | A `SUPPRESSED` owner answer is mapped to "not sent" and never retried: `direct-send.service.ts:137`, tested at `direct-send.service.unit.spec.ts:129`, `secure-send.service.unit.spec.ts:223`, `leads/lead-notifier-direct.unit.spec.ts:116`, `availability-launch-notices-direct.unit.spec.ts:181`. `direct-send-local-golden.unit.spec.ts` (PR 630) pins, byte for byte, what the LOCAL hub receives; it is not a consent or suppression comparison. Missing: a fixture matrix that runs the same synthetic recipients (consented, not consented, opted out, suppressed) through LOCAL and REMOTE and compares send or no-send. | CODE-READ |

Count: 0 COVERED, 3 PARTIAL (lines 1, 4, 5), 2 OPEN (lines 2, 3).

## Red-first test plans for each gap

Each plan writes the test first and confirms it fails for the stated reason before any fix. Where the gap is missing evidence rather than missing code (lines 4 and 5), the test may pass on its first run; to keep the method honest, first run it against a deliberate mutation (named below), see it fail, then remove the mutation. All fixtures use synthetic addresses only (example.com, reserved test numbers). File names are proposals for the PR that owns each slice.

### Line 1: the four conversational sites (`-5b`) and the one remaining direct hub call

- Test file: `apps/api/src/p12-02-send-sites.unit.spec.ts` (static scan of Marketplace source).
- Scanner rule (exact): read every `apps/api/src/**/*.ts` file whose name does not end in `.spec.ts`; drop `//` line comments and `/* ... */` block comments (string and template literals left intact); count the remaining source lines that contain a code call `hub.send(` or `hub.sendWithFailover(`. Exclude the two wrapper files `common/ports/direct-send.service.ts` and `common/ports/secure-send.service.ts`. Also exclude a call line that carries, on the same line or the line directly above, the marker `LOCAL fallback`, matched case-insensitively. The marker convention exists and is used only in the two wrappers: `direct-send.service.ts:22` (doc comment naming "the `LOCAL fallback` marker the scanner of the plan (F-8) looks for"), `direct-send.service.ts:132` (`// P12-02 LOCAL FALLBACK:` above the `hub.send(` at `:133`), `secure-send.service.ts:89` (`// P12-02 LOCAL FALLBACK:` above the `hub.sendWithFailover(` at `:90`), all at `cd87a2e2` (at `403f57df` the `direct-send.service.ts` pair was `:99`/`:100`). No file outside the wrappers carries the marker, so at both pins the marker exclusion removes nothing beyond the wrapper files. The comment exclusion matters: `direct-send.service.ts:22` and `secure-send.service.ts:7` contain `hub.send(` / `hub.sendWithFailover(` text inside comments.
- Measured counts under this rule (MEASURED, Python scan over `git show` output, 886 non-spec files at `403f57df`, 887 at `cd87a2e2`):

| Pin | Outside the two wrappers | Of which in the three `-5b` files | Other |
|---|---|---|---|
| `403f57df` (before PR 694) | 5 | 4: `assistant.orchestrator.ts:336`, `assistant.router.ts:45` and `:90`, `whatsapp-booking.service.ts:51` | 1: `leads/lead-notifier.ts:41` |
| `cd87a2e2` (PR 694 merged, current main) | 1 | 0 | 1: `leads/lead-notifier.ts:41` |

  The first version of this note said "today it is 4"; that missed `lead-notifier.ts:41` and was wrong.
- Failing assertion first, in two scopes so the zero target is reachable:
  1. `-5b` scope (the Line 1 target of this note): in `channels/whatsapp-booking.service.ts`, `ai-gateway/assistant/assistant.router.ts` and `ai-gateway/assistant/assistant.orchestrator.ts`, the count is 0. It was 4 at `403f57df` and is 0 at `cd87a2e2`, so this scope is now met. PR 694 already pins it (CODE-READ at `cd87a2e2`): `apps/api/src/channels/wa-conversation-remote.unit.spec.ts:168-182`, `describe('scanner shape')` with `it('booking and assistant sites do not call hub.send directly')` at `:169`, reads exactly those 3 files (`:172`) and asserts `expect(text).not.toMatch(/hub\.send\(/)` at `:174`, plus the key shapes `directKey('wa-book', c.id, event, id, ordinal)` at `:178` and `consent_invite', week` / `rate_limited', hour` at `:180-181`. Its scope is those 3 files only: it does not cover `lead-notifier.ts` or any other file, it does not look for `hub.sendWithFailover(`, and its regex would also match a comment that contains `hub.send(`.
  2. Repo-wide scope (the rule above over all of `apps/api/src`): the count is 0. Today (`cd87a2e2`) it is 1, `leads/lead-notifier.ts:41`, listed separately as the one remaining site. This assertion stays red until the follow-up below lands; it is not met by PR 694, which does not touch `lead-notifier.ts`.
- `lead-notifier.ts:41` in detail (CODE-READ at `cd87a2e2`, file unchanged since `403f57df`): the private helper `send` returns `this.direct ? this.direct.send({ site: 'LEAD_ACK_AND_TEAM_NOTICE', key, msg }) : (this.hub.send(msg as never) ...)`. Its four callers (`:49`, `:57`, `:79`, `:100`) are the four `LEAD_ACK_AND_TEAM_NOTICE` swap-plan sites. `DirectSendService` is injected `@Optional()` (`:38`); the Nest module always provides it (`leads/leads.module.ts:17`), so in the running app the hub branch is reached only when a caller builds `LeadNotifier` by hand. The only such callers are specs, for example `direct-send-local-golden.unit.spec.ts:154`, which builds it without the helper and so depends on this branch.
- Proposed follow-up for `lead-notifier.ts:41` (note only; this PR changes no Marketplace code): make `DirectSendService` a required dependency of `LeadNotifier` and delete the hub branch, so the only LOCAL hub call for `LEAD_ACK_AND_TEAM_NOTICE` is the marked one inside `DirectSendService` (`direct-send.service.ts:132-133`). The specs that build `LeadNotifier` by hand, including `direct-send-local-golden.unit.spec.ts:154`, then pass a LOCAL `DirectSendService` built over the same fake hub; the golden bytes must not change. Adding the `LOCAL fallback` marker to `:41` instead would make the repo-wide count 0 without changing code paths, but it would keep a second LOCAL path outside the wrappers, which is the trap F-8 in `P12_02_5A_5D_MARKETPLACE_SWAP_PLAN_2026-12-27.md` warns about; it is the weaker option.
- Second assertion: with `SEPARATION_PORT_NOTIFY_SENDDIRECT_REMOTE=true` and `WA_CONVERSATION_REMOTE=true`, each conversational site makes one `notify.sendDirect` call with a key and 0 hub calls; with either flag off, the hub receives the same object as today. PR 694 adds `channels/whatsapp-booking-remote.unit.spec.ts`, `ai-gateway/assistant/assistant-remote-retry.unit.spec.ts` and related specs in this area; whether they cover every site in both flag states was not checked for this note.
- Fix: `-5b` scope, done by PR 694 (merged, `cd87a2e2`); repo-wide scope, the `lead-notifier.ts` follow-up above.

### Line 2: `/admin/messaging/channels` served by the owner

- Test files: `apps/api/src/service-exclusions/messaging.unit.spec.ts` (new) and `apps/api/src/service-profile/kernel-owner-rules.unit.spec.ts` (extend).
- Failing assertion first: with the slot's own flag on, `messagingExclusions(env)` returns an entry for the messaging operations controller slice whose `reason` contains `P12-02` and whose `servedBy` is the owner; today it returns `[]`. In the route-map spec, `matchesAny(MAP.kernelOwnerRules, '/api/v1/admin/messaging/channels')` and `'/api/v1/admin/messaging/channels/whatsapp/templates'` are `true`; today both are `false`.
- Keep-green assertion: with the flag unset, `messagingExclusions({})` still returns `[]` (merge changes nothing on a running container).
- Fix: the owner-only controller slice in backend-components (design 4.2, BC P12-02-3a), then the Marketplace slot entry in `service-exclusions/messaging.ts`, then a `kernelOwnerRules` entry for `admin/messaging/channels` in `scripts/gen-service-route-map.mjs` and the regenerated `boundaries/service-route-map.json`.

### Line 3: `/admin/comms/communications` served by the owner

- Test file: `apps/api/src/service-profile/kernel-owner-rules.unit.spec.ts` (extend) plus the new `service-exclusions/messaging.unit.spec.ts`.
- Failing assertion first: `matchesAny(MAP.kernelOwnerRules, '/api/v1/admin/comms/communications')` is `true`; today it is `false`. With the slot flag on, the exclusion list includes the comms module with a `P12-02` reason.
- Deliberate change to an existing assertion: `/api/v1/admin/comms/costs` and `/api/v1/admin/comms/shadow-parity` move out of the must-not-match list at line 62, because the design moves the whole comms admin controller.
- Keep-green assertion: `/api/v1/comms/v1/requests` still reaches the owner's product-key ingress with the same URL and signature contract.
- Fix: a comms root exclusion entry in the P12-02 slot (design 4.1: the comms module has no other Marketplace user) and a kernel-owner rule for `admin/comms` that replaces the narrower `admin/comms/audit`.

### Line 4: same key twice gives one row at the owner, zero Marketplace rows

- Test file: `apps/api/src/common/ports/direct-send-idempotency.unit.spec.ts`, using the pinned owner handler through the real `PortClients`, as `secure-send.service.unit.spec.ts` does for `sendSecure`.
- Failing assertion first: for each `sendDirect` purpose, two sends with the same key give exactly one call to the owner's `MessageLog` writer, the same answer both times, and 0 calls to the Marketplace-side hub.
- Mutation to prove the test can fail: drop `idempotencyKey` from the options at `direct-send.service.ts:123`; the test must then go red (two owner writes).
- Later measurement (not a unit test): `apps/api/test-two-service/messagelog-owner-idempotency.int.spec.ts`, REMOTE flag on, asserts the owner `MessageLog` count goes up by 1 and the Marketplace database `MessageLog` count goes up by 0 for a repeated key. This becomes MEASURED-SCRATCH only when run on a scratch stack.
- Fix: none expected in Marketplace code; if the owner writes twice, the fix belongs in the backend-components owner handler.

### Line 5: consent and suppression parity matrix

- Test file: `apps/api/src/common/ports/direct-send-consent-parity.unit.spec.ts`. If the real hub needs a database, run it as `apps/api/test/direct-send-consent-parity.int.spec.ts` instead, following `test/consent.int.spec.ts`.
- Matrix: synthetic recipients (consented, not consented, opted out by STOP, suppressed address) times every `sendDirect` and `sendSecure` purpose (and the conversational purposes `WA_BOOKING_REPLY` and `AI_ASSISTANT_REPLY`, on main since PR 694 at `cd87a2e2`), each run once LOCAL (the pinned hub) and once REMOTE (the pinned owner handler).
- Failing assertion first: the list of cells where LOCAL and REMOTE disagree on "sent or not sent" is empty, and the suppressed recipient causes 0 provider adapter calls in both modes.
- Mutation to prove the test can fail: wrap the REMOTE handler so it skips the suppression check; the suppressed row must then go red.
- Fix: if a real difference shows up, fix it in the owner handler in backend-components, never by loosening the Marketplace side. Consent enforcement is a safety control and is never put behind a flag.

## What could not be verified

- No test was run; existing tests are cited as present, not as passing.
- Of the PR 694 specs, only the static guard in `channels/wa-conversation-remote.unit.spec.ts:168-182` was read (CODE-READ, see Line 1); the other PR 694 specs were not read for this note, and none was run.
- The scanner counts in Line 1 come from a one-off Python scan of `git show` output, not from a spec in the Marketplace repo; the repo-wide scanner spec does not exist yet.
- Whether the owner handler in platform 0.81.0 writes exactly one `MessageLog` row for a repeated `sendDirect` key is not shown by any Marketplace test found here.
- Nothing here is deployed. All routed sites stay behind flags that are OFF by default, so activation is NOT_ACTIVE.

## Resolved after review

- B1 (Kimi review at `016f34d6`, re-bound by DeepSeek at `008f6924`; Line 1 static guard count and scope). What changed: the scanner rule is now stated exactly (non-spec `apps/api/src/**/*.ts`, comments dropped, the two wrapper files excluded, lines marked `LOCAL fallback` case-insensitively excluded, with the marker convention cited at `direct-send.service.ts:22`, `:132` and `secure-send.service.ts:89`). Measured counts are given at both pins: 5 at `403f57df` (4 in the `-5b` files plus `lead-notifier.ts:41`) and 1 at `cd87a2e2` (`lead-notifier.ts:41`). The wrong "today it is 4" line is corrected. The zero target is split: the `-5b` 3-file scope is met at `cd87a2e2` and pinned by PR 694's guard at `wa-conversation-remote.unit.spec.ts:169-174`; the repo-wide scope stays red on `lead-notifier.ts:41`, with a proposed follow-up. The "land PR 694" fix and the UNVERIFIED wording about PR 694's guard are replaced by the merged state and the CODE-READ guard citation. The "What could not be verified" entries are updated to match.
