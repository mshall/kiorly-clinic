# Decision sheet — `apps/api/test-two-service/private-stack.e2e.spec.ts` (Row 5, last open item in aa724's #465 lane)

> **Status:** DECISION SHEET — docs-only, read-only evidence; **no #465/marketplace file edited, no code/config/CI/flag changed, no test executed** · **Scope:** this file only · **As of:** 2026-12-22T23:44Z (03:44 GST, 23 Dec 2026)
>
> **Recommendation: RETIRE (delete) the parked spec in #465; do not rewrite it as a manual two-service e2e.** The file is dead code today: no jest project collects it, tsconfig excludes it, 4 of its 16 imports no longer resolve, and the single-process marketplace assumption it was written against was removed with the provider zone. Every behaviour it asserts is covered by running CI suites **except interactive sign-in against the real Passport dev IdP**, which is a Passport-owned smoke and not a marketplace separation property. Deleting it is a 1-file change in aa724's next #465 head; the narrow residuals are listed for separate tracking and none blocks merge.

## Decision requested

| # | Ask | Owner | Size |
|---|---|---|---|
| D1 | Approve **Option B (retire)**: delete `apps/api/test-two-service/private-stack.e2e.spec.ts` in the next #465 head; update `apps/api/test-two-service/README.md` status line and PR-body item 2 so the "every spec rewritten or moved" claim is accurate | coordinator approves; **aa724** edits #465 | XS (1 file, 167 lines deleted) |
| D2 | Optional dead-code cleanup in the same head: `apps/api/package.json:46` `test:e2e:private`, the `e2e` jest project (`apps/api/jest.config.js:41-49`), `apps/api/test/e2e/passport-login.ts` (its only importer is the deleted spec) | aa724 | XS (≤10 lines + 1 unused helper) |
| D3 | Track the three residual assertions (R1–R3 below) outside #465; do **not** add a manual e2e or a new CI job in #465 | Passport owner (R1); provider/marketplace test owner (R2, R3) | S (~3 lines each for R2/R3) |

---

## 1. What the file is (at #465 head `71969ea0`)

Read via `git show 71969ea0:apps/api/test-two-service/private-stack.e2e.spec.ts` from `/Users/shall/Documents/Peraonal/Work/kiorly-marketplace` (read-only). The blob is byte-identical at `7f073ed2` and `71969ea0` (`git diff --quiet 7f073ed2 71969ea0 -- <file>` → identical).

| Metric | Value | Evidence |
|---|---|---|
| Size | **167 lines, 16,343 bytes, 1 file** | `wc -l` / `wc -c` on the blob |
| Tests | **6 `it()` cases in 1 `describe`**, **40 `expect()` calls** | lines 47, 85, 94, 116, 125, 143, 155 |
| Imports | 16 import lines; **4 relative imports unresolved** | lines 9, 14, 15, 16 (see §2) |
| Setup | boots the marketplace `AppModule` **in-process** on a TCP port (`Test.createTestingModule`), truncates every table, seeds flags, inserts gate evidence for `market.eg.live` + `kiorly.pharmacy_orders`, calls `CatalogService.syncOnce()` | lines 65, 71-82 |
| External dependencies | real Passport dev IdP (phone OTP + PKCE, separate process/DB, `KX_DEV_OTP_BYPASS=true`), fake Clinic (`FakeKiorly`), inline HTTP Pharmacy fake (3 routes), fake PSP (`FakePspAdapter`), private Postgres | lines 18-30, 32-45, 70, 81 |

### The 6 cases

| Case (line) | What it asserts |
|---|---|
| **E01** (85-92) | Real Passport access token accepted: profile PUT 200, consent `<300`, profile GET 200; access token with `sub` swapped (forged) → 401; no token → 401 |
| **E36/E30/E31** (94-114) | Search returns the seeded provider; hold 201 `HELD`/deposit 15000; confirm 200; deposit checkout 200; USD capture → 409; signed capture accepted; duplicate capture ignored (`ledgerTx` key `capture:<id>` count 1); `CANCELLED_BY_CLINIC` → 200; `refundedMinor == amountMinor`; debit sum == credit sum; patient has ≥1 message with `INAPP`/`SENT` |
| **E36 failure** (116-123) | Clinic `holdMode='5xx'` → `POST /bookings` is 503 with code `CLINIC_SYSTEM_BUSY`; `paymentIntent.count()` unchanged |
| **E16 eRx** (125-141) | Partner pharmacy registered, patient link + shared record created; choose pharmacy 200; `PrescriptionIssued` applied; pharmacy receives exactly 1 `PrescriptionIssued`; payload JSON does not contain patient `sub`; controlled item (`tramadol`, `controlled:true`, `SCHEDULE_II`) → event `IGNORED` and 0 deliveries |
| **E12/E19** (143-153) | Validly signed `VISIT_SUMMARY_SHARED` → `APPLIED`, `GET /me/vault` lists a `VISIT_SUMMARY`; webhook signed with `'wrong'` secret → 401 |
| **G-P0-03** (155-166) | `KIORLY_WAITLIST_OFFERS_INBOUND='true'`; waitlist join 201; `WAITLIST_OFFER` → `APPLIED`; `GET /waitlist` offer `source:'CLINIC'`, `status:'OFFERED'`; accept → 200 `CONFIRMED` |

---

## 2. Why it does not run anywhere today (CI cost/time = **0**)

Static configuration at `71969ea0` (no test runner executed in this work):

| Gate | Config | Does the parked file match? |
|---|---|---|
| jest project `two-service` | `testMatch: ["<rootDir>/test-two-service/**/*.int.spec.ts"]` (`apps/api/jest.config.js:33`) | **No** — the file ends `.e2e.spec.ts` |
| jest project `e2e` | `testMatch: ["<rootDir>/test/e2e/**/*.e2e.spec.ts"]` (`apps/api/jest.config.js:45`) | **No** — the file sits under `test-two-service/`, and `test/e2e/` now holds only `passport-login.ts` |
| `npm run test:e2e:private` | `jest --selectProjects e2e --runInBand` (`apps/api/package.json:46`) | selects **0 spec files** |
| TypeScript | `tsconfig.json` `include: ["src/**/*", "test/**/*", "prisma/seed.ts"]` | **No** — `test-two-service/` is outside typecheck/compile (README: "outside `test/` and outside tsconfig") |
| CI workflows | grep of `.github/workflows` at `71969ea0`: no reference to the API spec or `test:e2e:private`; `cross-browser.yml:40` uses the unrelated web UI stack `apps/web/e2e/ui-review/private-stack.mjs` | **No job** |
| Shard timing data | `apps/api/test-two-service/shard-times.json` has **0** entries for `private-stack` | never collected |
| Last green run `51117148588` (24/24 SUCCESS at `7f073ed2`) | six shards run only the 69 `*.int.spec.ts` suites | private-stack not run |
| Run `51198380967` (in progress at 23:44Z) | shard 9/9 failed on `revenue-assurance.int.spec.ts` (1 failed / 86 passed); its "Ran all test suites within paths" list names 8 suites, none is private-stack | private-stack not run; shard-9 failure is unrelated |

- **CI cost today: 0 runner-minutes, 0 jobs, 0 shard time.** None of the three green/red runs above ever executed it.
- **Manual-only by design.** Created `01d0436b` (2 Dec 2026) with its own jest `e2e` project; the only recorded run is in that commit message: "6/6 on Postgres :55731 with Passport :4491 and Kiorex :4091" — no duration recorded, plus the note "Passport allows 5 OTP sends per phone per hour, so rerun sparingly or reset its DB". No workflow ever referenced `test:e2e:private`.
- **Broken imports (4 of 16)** at `71969ea0`: line 9 `../../src/catalog/catalog-public` (the whole `apps/api/src/catalog/` directory is deleted); line 14 `../fake-kiorly` (resolves to `apps/api/fake-kiorly.ts` — missing; real file `apps/api/test/fake-kiorly.ts`); line 15 `../harness` (same, `apps/api/test/harness.ts`); line 16 `./passport-login` (`apps/api/test-two-service/passport-login.ts` missing; real file `apps/api/test/e2e/passport-login.ts`). The parked copy therefore cannot load as-is.

---

## 3. History — why it remained after the Q1b move

| Date | Commit / message | What happened |
|---|---|---|
| 2026-12-02 | `01d0436b` | Created as `apps/api/test/e2e/private-stack.e2e.spec.ts` with a new `e2e` jest project; manual run against real Passport dev IdP + private Postgres; never wired into CI |
| 2026-12-02..19 | naming/import commits (`32b5d026` created web UI stack, `a0b606d5`, `2e421d45`, `f135ccd2`, `6fe114e2`, `0741103a`, `bc4d7815`, `2fe6b78a`, `66487577`, `9f544e41`, `a2dbae37`, `2444fe5a`, `3e97f09f`) | Only renames/package re-points; stays a single-process marketplace e2e |
| 2026-12-21 | `34f2cda4` "park the two-service journey specs verbatim in test-two-service/ (nothing deleted)" | Added verbatim at `apps/api/test-two-service/private-stack.e2e.spec.ts` (167 lines) alongside the other parked journeys; README says "kept verbatim … until the cross-service integration job exists" |
| 2026-12-21 | `ae2cf32b` | Original `apps/api/test/e2e/private-stack.e2e.spec.ts` deleted |
| 2026-12-22 | coordinator 2030Z (mailbox `20261222T2030Z-…-q1b-answer-and-465-merge-gate.md:13`) | Q1b superseded: 9 of 11 specs live in provider main; the two left (`private-stack.e2e.spec.ts`, `growth-propagation-readers.int.spec.ts`) sit in aa724's #465 lane; nobody opens a parallel marketplace test PR |
| 2026-12-22 | `7f073ed2` (17:01Z) | "HTTP rewrites, empty jest ignore list" — other two-service specs rewritten; **private-stack untouched**. README still says "Status and owner: tracked in PR #465 (coordinator decision pending)" (`README.md:11`) |
| 2026-12-23 | `71969ea0` (03:31 GST / 22 Dec 23:31Z) | Head moves to route-map/shard work; private-stack **still present, byte-identical**; `growth-propagation-readers` case moved to `widget.int.spec.ts`; the PR-body draft (`_docs/service-separation/465-pr-body-draft-2026-12-22.md:48`) still lists both under "Last 2 HTTP rewrites" |

**Why it was left behind:** it is not a provider-owned spec that could be moved to `kiorly-provider-services` main — it is a cross-service journey (real Passport dev IdP → marketplace API → provider booking/search/pay → fake pharmacy) whose only home was a manual single-process marketplace e2e. The two-service CI job (`two-service-prepare` + 9 shards, `.github/workflows/ci.yml:258-260,311-400`) boots the marketplace through `test/two-service.ts` with a **JWKS-only identity stub** (`apps/api/scripts/two-service-idp.mjs:1-3`, started at `ci.yml:371`), not the real Passport dev IdP, so the spec could not simply be renamed `*.int.spec.ts`. Provider main (`0c70268f`) has **no** copy: `apps/api/test/e2e/` returns 404 / is absent from the tree; only pre-extraction rehearsal worktrees carry the old snapshot. No owner ever rewrote it; README defers the decision to the coordinator.

**Current PR state at 23:44Z:** marketplace #465 head `71969ea066a6fd93f4e7fba2fd242799b4c905b5`, OPEN, **draft=true**, mergeState UNSTABLE, CI run `51198380967` in progress; marketplace main `78a453b4`. Provider main `0c70268f2bece409111c2e65d9d9a913a8b8a294`.

---

## 4. Coverage today: what is already asserted by running CI suites vs what the parked spec alone says

Running-CI references are at marketplace `71969ea0` unless marked **provider main** (`mshall/kiorly-provider-services` `0c70268f`). "Running" = collected by `api-integration`/`api`/`unit` or by the provider repo's `integration`/`unit` jobs.

| Parked case | Covered today by running suites | Residual only in the parked spec |
|---|---|---|
| **E01** real Passport token accepted; forged/missing token 401 | `apps/api/test/recovery-authz/security-regression.int.spec.ts:102-107`: wrong audience, wrong issuer, unsigned/alg-none, foreign-key token, access-token-as-logout-token all 401; `apps/api/test/recovery-authz/authz-matrix.int.spec.ts:210-212` INV-1 anonymous 401 on every non-public route; every two-service request verifies a real RS256 JWKS signature against the stub key (`test/two-service.ts:26-32`) | **Interactive real Passport dev IdP sign-in** (phone OTP + PKCE S256 → token → API accepting it, no verifier override). Marketplace CI intentionally uses the JWKS-only stub (`two-service-idp.mjs`), no `/auth` `/interaction` `/token`. Real-IdP login exists only in non-CI e2e: `apps/mobile/e2e-web/patient-app.spec.ts:15-22` (real Passport; mobile CI job runs typecheck/jest/dev-user check, `.github/workflows/ci.yml:466-487`, not Playwright) and provider `apps/widget/e2e/real-passport.spec.ts` (real stack; provider CI runs only the hermetic widget suite, not `real-passport`) |
| **E36/E30/E31** discovery + deposit booking + refund + ledger + notification | Search/book/confirm: `test-two-service/availability.int.spec.ts`; deposit capture, cancel refund, ledger balanced: `test-two-service/growth-credit.int.spec.ts:150-170` (`capture`, `CANCELLED_BY_CLINIC`, `unbalanced()`), `test-two-service/control-center-ao-money.int.spec.ts:22,60,71,115-120`; in-app notification `INAPP`/`SENT`: `test-two-service/engagement.int.spec.ts:26`; currency mismatch 4xx: **provider main** `apps/api/test/pay-edge.int.spec.ts:45` and `pay-webhook-hosts.int.spec.ts:50`; duplicate capture/processed once: **provider main** `pay-edge.int.spec.ts:26` (6 concurrent → capture once), `pay-webhook-hosts.int.spec.ts:29` (same event twice → DUPLICATE); ledger invariants: **provider main** `financial-invariants.int.spec.ts:19` | Only the single all-in-one sequence through `POST /bookings` → `/deposit-checkout` → signed PSP webhook → `CANCELLED_BY_CLINIC` → INAPP message. No unique assertion; currency-mismatch/duplicate capture are covered at the provider Pay layer rather than via deposit-checkout (minor seam difference) |
| **E36 failure** Clinic down → 503 `CLINIC_SYSTEM_BUSY`, nothing charged | **provider main** `apps/api/test/booking.int.spec.ts:147-153`: `holdMode='5xx'` → `POST /bookings` 503 with `CLINIC_SYSTEM_BUSY` (and circuit-breaker 6th call never sent); `:118-123` confirm timeout → 503 `CLINIC_SYSTEM_BUSY`; `:133-137` confirm 5xx → 503. Also `test-two-service/whatsapp-booking.int.spec.ts:112-116` for hold 409 `SLOT_TAKEN` | Explicit "`paymentIntent.count()` unchanged after failed hold" assertion. Structural: the deposit intent is created only at `deposit-checkout`, which runs after `confirm`, so a failed hold cannot create one. Very low risk |
| **E16 eRx** chosen pharmacy only, subject not sent, controlled never relayed | Chosen-pharmacy-only, branch, exactly once, other pharmacy 0: `test-two-service/rx-choice.int.spec.ts:81-92` (and `:93-100` parked release); receipt redaction + encrypted envelope + signed delivery only to bound pharmacy: `apps/api/test/rx-relay.int.spec.ts:71-80,81-98`; controlled medicines never relayed (`CONTROLLED_NOT_PERMITTED`, flag/policy independent): `apps/api/src/rx-relay/rx-relay-controlled.unit.spec.ts:6-18` (unit job) | Explicit "the pharmacy's received HTTP payload JSON does not contain the patient `sub`" is not asserted verbatim (receipt redaction is). Very low risk |
| **E12/E19** vault read-through + bad signature | `test-two-service/records.int.spec.ts` RC-01 (`:31-52` vault list/view, encrypted at rest, receipt redacted; `:54-61` bad signature → `IGNORED`, nothing stored); `test-two-service/g-p0-02-consent-revoked.int.spec.ts:35` shareSummary flow; webhook bad signature → 401: **provider main** `apps/api/test/waitlist-clinic-offer.int.spec.ts:77-79` (and `webhook-routing` specs) | None material |
| **G-P0-03** Clinic waitlist offer accepted | **provider main** `apps/api/test/waitlist-clinic-offer.int.spec.ts` (10 tests): offer recorded/notified once with dedupe, scope, bad signature 401, flag OFF, expired; "accept goes to the Clinic … records a CONFIRMED Kiorly booking", another patient 404, UNAVAILABLE → 409 (seen at lines 39-87, 111-125). **provider main** `apps/api/test/waitlist.int.spec.ts:82-99` accept creates the hold | None material |

---

## 5. Options

| | **Option A — rewrite as a manual two-service e2e** | **Option B — retire (recommended)** |
|---|---|---|
| What changes | Rebuild the spec against the two-service harness (`apps/api/test/two-service.ts`, `createCtx()` with `TWO_SERVICE=1`; marketplace in-process on fixed port 4390, real provider process on 4021, two DBs); fix 4 imports; replace deleted `CatalogService.syncOnce` with harness `seedProvider`/fixtures; replace in-process `FlagsService.seed`, `PartnerRegistry.upsert`, `OutboxService.processBatch`, `RxRelayService.processBatch` and direct single-DB `prisma.paymentIntent`/`ledgerTx`/`ledgerEntry`/`message` with harness helpers/HTTP/split-DB proxy; keep the inline Pharmacy fake and Clinic fake via `c.kiorly`; keep the real Passport dev IdP process; add a manual runner/runbook + fix the jest config/script so the file is collected again | Delete `apps/api/test-two-service/private-stack.e2e.spec.ts`; update `apps/api/test-two-service/README.md:1,11` and PR-body item 2; optionally remove dead `test:e2e:private` (`apps/api/package.json:46`), the `e2e` jest project (`apps/api/jest.config.js:41-49`) and `apps/api/test/e2e/passport-login.ts` (only importer is this spec) |
| Size | **Large (estimate, not measured):** essentially all 167 lines revisited; setup/hooks lines 50-83 rewritten; 6 cases revalidated; new manual launcher/runbook (~50-120 lines config/docs) because no manual two-service run recipe exists (the CI job recipe in `.github/workflows/ci.yml:258-400` is not a documented local command); **≈0.5–1.5 engineer-days before debugging**, and it stays manual | **XS:** 1 file deleted (167 lines), 2-4 doc lines (README + PR body), optional ≤10 lines dead script/config + 1 unused helper. Zero lines in `apps/api/src` |
| Risk | **Medium–High:** manual-only so it rots again (it already rotted once); Passport OTP rate limit (5/hour/phone) makes reruns flaky; 4 processes/2 DBs + pinned provider build; needs real Passport dev IdP version compatible with the current API; cannot be verified green in CI without a new job (more runner minutes/Passport service); touches #465 files while #465 is on the critical path; a green run proves nothing CI enforces | **Low:** no running suite or assertion changes; CI cost unchanged (0); only the composite manual journey and the interactive Passport sign-in leave the repo — neither is CI-enforced today. Keeping it parked (the no-decision option) is worst: dead code stays while PR-body item 2 implies an unfinished rewrite and the file suggests coverage that does not exist |
| Who owns | **aa724** for the marketplace file/jest config (only #465 file owner, per coordinator 2200Z) + Passport dev IdP setup from the Passport owner; rewrite estimate not validated by aa724 | **aa724** (delete + README/PR-body line in #465); coordinator approves. Residuals R1–R3 tracked separately (§6) with the owners named there |
| Coverage effect | Preserves the composite manual journey + real-Passport sign-in, but only when someone runs it by hand | No CI coverage lost (nothing ran in CI). Residuals R1–R3 below |

---

## 6. Residual gap register if retired

| ID | What is lost | Covered elsewhere? | Severity for #465 / separation | Owner + action |
|---|---|---|---|---|
| **R1** | Interactive sign-in against the real Passport dev IdP (phone OTP + PKCE) accepted by the marketplace API with no verifier override | Not in CI. Passport-owned dev IdP tests exist in the Passport repo (handoff line 465: dev-idp tests honour `TEST_DATABASE_URL`, 519 pass); real-Passport flows exist in non-CI `apps/mobile/e2e-web/patient-app.spec.ts` and provider `apps/widget/e2e/real-passport.spec.ts` | **Low** — an identity-provider integration smoke, not a marketplace code concern; the marketplace side guards (JWKS RS256 verification, wrong iss/aud/key/alg 401) are covered in `api-integration` | **Passport owner / coordinator**: keep or add a Passport real-IdP smoke outside #465; not a merge blocker |
| **R2** | Explicit "failed hold created no `paymentIntent`" count | Provider `booking.int.spec.ts:147-153` asserts 503 `CLINIC_SYSTEM_BUSY`; deposit intent is only created at deposit-checkout after confirm | **Very low** | Provider test owner: optional ~3-line assertion in `booking.int.spec.ts` (or leave as structural) |
| **R3** | Explicit "patient `sub` absent from the HTTP payload the pharmacy received" | Receipt redaction (`rx-relay.int.spec.ts:71-80`), chosen-pharmacy-only (`rx-choice.int.spec.ts:81-92`), controlled never relayed (`rx-relay-controlled.unit.spec.ts:6-18`) | **Very low** | Marketplace test owner: optional ~3-line assertion in `rx-choice.int.spec.ts` |
| **R4** | One composite end-to-end run crossing Passport → search → booking → deposit → refund → eRx → vault → waitlist in a single process | Replaced by 69 `test-two-service` integration suites + provider integration suite (93 test files on provider main) + non-CI mobile/widget real-stack e2e | **Low** — acceptable for `SEPARATION VERIFIED`; if a full-stack smoke is wanted later, build it as a **CI-run** two-service smoke after #465 merges and provider is deployed on TEST, not as a manual suite | Coordinator: no action before merge; optional post-merge item |

---

## 7. Recommendation

1. **Adopt Option B (retire).** At the next #465 head, aa724 deletes `apps/api/test-two-service/private-stack.e2e.spec.ts` (167 lines), updates `apps/api/test-two-service/README.md` (drop the "tracked in PR #465 (coordinator decision pending)" parking status for this file) and PR-body item 2 to: *"Last HTTP rewrite: none remaining — `growth-propagation-readers` case now runs in `widget.int.spec.ts`; `private-stack.e2e.spec.ts` retired (parked copy removed; assertions covered by existing two-service/provider suites; real Passport IdP smoke tracked by Passport owner)."* Optional in the same head: remove the dead `test:e2e:private` script, `e2e` jest project comment, and unused `apps/api/test/e2e/passport-login.ts`.
2. **Do not rewrite as a manual two-service e2e in #465** and do not add a CI job for it. A manual suite repeats the rot that made this decision necessary; a CI port would only gain the provider-side integration already exercised by `test-two-service` plus an identity flow that is not the marketplace's to own.
3. **Track R1–R3 outside #465** (owners above). None is a merge gate for #465 and none changes CI coverage (the file never ran in CI).

**Evidence labels:** all file/config/history facts above are read from git/GitHub at the SHAs cited (read-only, MEASURED by direct inspection); no test was executed in this work (UNVERIFIED by run). The Option A effort figure is an estimate, not a measured result. Our deliverable is this docs-only decision sheet.

---

## Appendix — citations

- Marketplace #465: head `71969ea066a6fd93f4e7fba2fd242799b4c905b5` (also on `origin/pr465`, branch `agent/psvc-stage4-delete`); base main `78a453b4aebfede3f0f10e0f4e1c3fadce17c975`; previous head `7f073ed290b7bba53a0144def6bdf8c52db8dd9b`. Snapshot 2026-12-22T23:44Z: OPEN, draft=true, mergeState UNSTABLE, run `51198380967` in progress (shard 9/9 failed on `revenue-assurance.int.spec.ts`).
- Spec: `apps/api/test-two-service/private-stack.e2e.spec.ts` at `71969ea0` — 167 lines, 16,343 bytes, 6 `it()`, 40 `expect()`, 16 imports; identical to `7f073ed2`. Import breakage: lines 9, 14, 15, 16.
- Config: `apps/api/jest.config.js:28-49` (two-service testMatch `*.int.spec.ts`; e2e testMatch `test/e2e/**/*.e2e.spec.ts`; ignore list empty); `apps/api/package.json:46` (`test:e2e:private`); `apps/api/tsconfig.json` include list; `apps/api/test-two-service/README.md:1-11`; `apps/api/test-two-service/shard-times.json` (no private-stack entry); `.github/workflows/ci.yml:258-400` (two-service job), `:371` starts `apps/api/scripts/two-service-idp.mjs`; `apps/api/scripts/two-service-idp.mjs:1-3` (JWKS-only stub).
- History: `git log --all --name-status -- '*private-stack*'` → `01d0436b` (A, 2 Dec 2026), renames/imports through `3e97f09f`, `34f2cda4` (A new path, 21 Dec 2026), `ae2cf32b` (D old path, 21 Dec 2026); `34f2cda4 --stat` (10 specs parked, file added with 167 lines); PR body draft `_docs/service-separation/465-pr-body-draft-2026-12-22.md:48` ("Last 2 HTTP rewrites … private-stack.e2e.spec.ts, growth-propagation-readers.int.spec.ts"); mailbox `20261222T2030Z-claude-coordinator-to-deepseek-q1b-answer-and-465-merge-gate.md:13`; `20261222T2200Z-claude-coordinator-to-all-FINISH-SEPARATION-WORK-SPLIT.md:19`; `20261222T2340Z-claude-coordinator-to-deepseek-review-465-head-and-next.md:26` (this Row 5 request).
- Coverage citations (marketplace `71969ea0`): `apps/api/test/recovery-authz/security-regression.int.spec.ts:101-107`; `apps/api/test/recovery-authz/authz-matrix.int.spec.ts:210-212`; `apps/api/test-two-service/availability.int.spec.ts:1-50`; `apps/api/test-two-service/growth-credit.int.spec.ts` (capture/cancel/unbalanced, lines 40-50, 150-170); `apps/api/test-two-service/control-center-ao-money.int.spec.ts:22,60,71,115-120`; `apps/api/test-two-service/engagement.int.spec.ts:26`; `apps/api/test/rx-relay.int.spec.ts:71-98`; `apps/api/test-two-service/rx-choice.int.spec.ts:81-92`; `apps/api/src/rx-relay/rx-relay-controlled.unit.spec.ts:6-18`; `apps/api/test-two-service/records.int.spec.ts:31-61`; `apps/api/test-two-service/g-p0-02-consent-revoked.int.spec.ts:35`; `apps/api/test-two-service/whatsapp-booking.int.spec.ts:112-116`.
- Coverage citations (provider main `0c70268f2bece409111c2e65d9d9a913a8b8a294`, read via GitHub contents API): `apps/api/test/booking.int.spec.ts:118-137,147-153`; `apps/api/test/pay-edge.int.spec.ts:26,45`; `apps/api/test/pay-webhook-hosts.int.spec.ts:29,50`; `apps/api/test/financial-invariants.int.spec.ts:19`; `apps/api/test/waitlist-clinic-offer.int.spec.ts` (10 tests); `apps/api/test/waitlist.int.spec.ts:82-99`; provider main tree has no `apps/api/test/e2e/` and no private-stack copy.
- Non-CI real-Passport e2e: `apps/mobile/e2e-web/patient-app.spec.ts:15-22`, provider `apps/widget/e2e/real-passport.spec.ts`; `apps/mobile` CI job `.github/workflows/ci.yml:466-487` runs typecheck/jest/dev-user check only.
