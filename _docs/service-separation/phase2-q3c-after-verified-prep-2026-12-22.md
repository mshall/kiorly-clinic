# Phase 2 Q3c — "After SEPARATION VERIFIED" rows: read-only prep checklist (2026-12-22)

> **Status:** **BUILT (docs only)** — preparation only; **0 After rows executed**, **0 triggers posted**, **0 PASS claimed**, **0 product/test/flag/TEST writes** · **Scope:** `_docs/service-separation/phase2-q3c-after-verified-prep-2026-12-22.md` (+ `.json` companion) · **As of:** 2026-12-22 (GST); docs read from this worktree at `376023b6`, mailbox files through `20261222T2005Z-…` · **Branch:** `deepseek/q3c-prep` · **Worktree:** `_worktrees/kiorly-clinic/deepseek-q3c-prep` · **Plan read:** `phase2-plan-2026-12-21.md` (350 lines, as-of 2026-12-21T19:37Z).
>
> **One-line key result:** **20** rows sit under the six programmes' **After SEPARATION VERIFIED** tables — P1 3, P2 3, P3 3, P4 5, P5 3, P6 3. **10** are DeepSeek-only, **1** shares DeepSeek with `ab6e41e2` (P5-6), **9** belong to other owners (`aa724` 4, `ab6e41e2` 4, and P2-6 is a joint `aa724` + `ab6e41e2` row counted in the 9). Every row needs the base trigger `SEPARATION VERIFIED on TEST | evidence`; **16 of 20** also name a further announcement, gate, window or prior-row prerequisite (4 are T0-only gates: P4-8, P6-4, P6-5, P6-6). No trigger is posted as of the docs read. This document is a ready-to-run checklist: **prepared = BUILT (docs), never PASS**.

## 0. Method, evidence labels and limits

- **Task:** standing-queue item **Q3c** (`_docs/agent-mailbox/20261222T1700Z-claude-coordinator-to-deepseek-STANDING-QUEUE.md`): read-only prep (checklists, fixtures) for the Phase 2 "After SEPARATION VERIFIED" rows; **do NOT start execution before the trigger**.
- **What was done:** read `phase2-plan-2026-12-21.md` §4–§9 (rows and programme notes), plus the existing Clinic `_docs/service-separation/` artefacts and mailbox notes cited in each row. Cross-referenced what is already BUILT/MERGED for each After row. Wrote this document and its JSON companion. **No SSH/SSM/curl/TEST call, no test/CI run, no npm install, no script execution, no flag or secret read, no worktree change outside this branch.**
- **Evidence labels only:** `BUILT`, `FIXTURE_TESTED`, `MERGED`, `DEPLOYED_TEST`, `VERIFIED_TEST`, `BLOCKED`, `UNVERIFIED`. This document is **`BUILT` (docs/prep)**. Every state quoted from another doc or mailbox is **`UNVERIFIED (from docs)`** here — not live re-verified. **No row is PASS, VERIFIED_TEST, or executed.** A dry-run is never evidence for a gate.
- **Gate-name collision (repeated from the plan):** KFB acceptance gates (24 gates/cell; KFB G07 = image per visible step + checksum, KFB G08 = frames passed capture checks; tool `platform/kfb-guides/acceptance/gates.mjs` in `kiorly-workspace`) are **not** separation drill gates G06–G13 (P4). Every G07/G08/G12/G13 below is the **drill** gate; every KFB Gxx is written "KFB Gxx".
- **Hard limits for every After row (plan §0):** AWS TEST only; synthetic data only; no production, Huawei, real patients/money/messages; never bypass MFA/TOTP; never enable `PROVIDER_SITES_ENABLED`, `platform.i18n_fr`, `platform.i18n_es` or any `LAUNCH_LOCKED` flag (except a founder-recorded gate); no force-push; no secrets in repos; Kiorly names only; no copies of moved provider code; one deploy/drill at a time. **V21 stays held for code** even after the trigger (P6 After rows are tooling hardening only, not V21 delivery).
- **All commands below are future-operator instructions, not executed here.** Placeholders such as `<build-id>`, `<utc>`, `<worktree>` are to be filled at run time from live state.

## 1. Trigger register (what unlocks what)

| ID | Announcement / condition | Posted? (docs read) | Unlocks |
|---|---|---|---|
| **T0** | **`SEPARATION VERIFIED on TEST | evidence`** (coordinator posts; evidence ref + time recorded in each artifact) | **Not posted** — plan as-of 21 Dec 19:37Z; coordinator REQUEST `20261222T1200Z` (c) restates gate stays; no later posting found in mailbox through `20261222T2005Z` | **All 20 After rows** (base trigger) |
| **T1** | **`PROVIDER ZONE REMOVED | sha`** (stage-4 #465 merged; marketplace build no longer contains provider zone) | **Not announced** as of docs read (`20261222T1200Z` decision (a): "Recompute X1/X3/X5 after PROVIDER ZONE REMOVED") | P4-4 (drill validity), P5-4, P5-5, P5-6, P3-5 (after stage 4) |
| **T2** | **`provider routed on TEST`** + live preflight confirms provider-only routes answered by `kx-test-platform-provider-1` | Not announced as of docs read | P4-4, P4-5, P4-6, P1-4, P2-4/5/6, P3-4 |
| **T3** | **Coordinator-approved window + scope lock** (stop set, route list, restore owner; one drill/deploy at a time) | Not granted as of docs read | P4-4 (G07-P6/P7), P4-5, P4-6, P4-7 (coordinator dispatches deploy) |
| **T4** | **Founder gate recorded** — `platform.i18n_fr` / `platform.i18n_es` on TEST (admin, MFA step-up) **and** coordinator sets `SITE_SERVED_LOCALES` on the test API | Not recorded in the plan's sense. **New 22 Dec input:** founder decision `20261222T2005Z-…-FOUNDER-DECISION-9-FLAGS.md` opens 9 launch-locked product flags (incl. `platform.i18n_fr`, `platform.i18n_es`) **via code default `UNMANAGED_DEFAULT_ON` on unmanaged TEST only**; managed control-plane values untouched; MFA step-up for gate changes untouched. Whether this satisfies P3-4's "only once the founder gate is recorded" is a **coordinator question to confirm, not assumed here** | **P3-4 compound trigger** (T0 + founder gate recorded); also P3-7 (Held gate) |
| **T5** | **Provider-side signed snapshot consumer + persisted LKG cache delivered/deployed** (P4 row 3, owner `ab6e41e2`; Start-now row, not an After row) | **NOT STARTED / gap** per prep `phase2-p4-startnow-prep-2026-12-21.md` §4.2; no later delivery found | P4-6 (G12), P3-6 (and improves P3-4) |
| **T6** | **G08 scope lock + Reading-A prerequisites** — founder chose **option B / literal Reading A** (`20261222T2000Z-…-G08-SCOPE-LOCK-READING-A.md`): stop Clinic; complete independent Pharmacy Switch **and** a second product migration through the Migration Hub; Hub sole writer; no provider-side subset substitute. Scope lock **is delivered**; prerequisites G08-P1…P8 remain unmet | Scope: delivered. Prereqs: **not met** (Hub owner, TEST deploy with Postgres, single writer, adapters, role, harness) | P4-5 |
| **T7** | **Two independently deployable images/tags + N/N-1 contract artifacts** (provider image tag/digest deployable; release inputs `provider_svc`, `provider_svc_sha`) | Not in place per docs read; provider TEST deploy blocked (missing `AWS_DEPLOY_ROLE_ARN` + IAM trust per prep §5.2) | P4-7, P4-8 |
| **T8** | **V21 entry P1 to P5 accepted by the coordinator + explicit V21 go** (Held-gate row 7; was worded "V20 done / predecessor acceptance" until 24 Dec 2026, see note at end) | Not given; `KIORLY-V21-CLINICAL-SEPARATION` state **WAITING_FOR_MARKETPLACE_SEPARATION** | No P6 After row needs T8 for dry-run tooling only; **any V21 code/repo/schema/deploy remains held** |

## 2. All 20 After rows — at a glance

| Row | Programme | Task (short) | Owner | Extra trigger beyond T0 | Target label | Size guess | Prep state |
|---|---|---|---|---|---|---|---:|---|
| **P1-4** | P1 Control Center recovery A–G | Re-run ws-B authenticated crawl + ws-G qualification through routed host | **DeepSeek** | T1, T2 | `VERIFIED_TEST` | L | Spec/harness deps triaged; run harness lives in marketplace (`Docs/recovery`, `tools/qualify`) |
| **P1-5** | P1 | ws-C data, revenue feed, provider revenue via provider ports | aa724 | T2 (two-service job; DEFECT-07 for bookings) | `FIXTURE_TESTED` / `MERGED` | L | Ledger rows C + spec triage done; suites in marketplace |
| **P1-6** | P1 | Provider-owned recovery surfaces + Help Center parity | ab6e41e2 | T2 | `MERGED` | M–L | Parity inventory done (22 parity / 6 gaps); provider repo work not started |
| **P2-4** | P2 KFB_VISUAL_GUIDES | Capture all 9 guides × 4 locales = 36 articles on routed TEST host | **DeepSeek** | T2 | `VERIFIED_TEST` | L | Capture harness prerequisites BUILT/MERGED (ws #478); browser capture UNVERIFIED; gated steps `BLOCKED` |
| **P2-5** | P2 | Re-run KFB acceptance on 9-guide bundle with full inputs; publish new tally | **DeepSeek** | T2 + P2-4 frames | `VERIFIED_TEST` | M | Harness inputs wired (#478); reference tally r2 185/48/48/7 at 8 guides; 9-guide full re-run not recorded |
| **P2-6** | P2 | Route parity for guide deep links + provider-owned hooks | aa724 (marketplace links) + ab6e41e2 (provider hooks) | T2 | `VERIFIED_TEST` / `MERGED` | M | Provenance map done: 36/36 Clinic-owned, 16/36 match, 20/36 mismatch; 31/31 selectors presentInProduct:false |
| **P3-4** | P3 fr/es rollout | Routed fr/es verification through `api.test.kiorly.com` with attribution | **DeepSeek** | **T4 founder gate recorded** + T2 (+ ideally P3-2/P3-6) | `VERIFIED_TEST` | M–L | Matrix + flags-off baseline done (33 rows; 113+15+3 probes, build `78a453b4`); gate not open in plan's sense |
| **P3-5** | P3 | Marketplace-owned fr/es routes intact after stage 4 | aa724 | T1 | `MERGED` | S–M | Baseline chunks recorded; suites owned by aa724 |
| **P3-6** | P3 | Provider-side locale flags from LKG snapshot cache | ab6e41e2 | T5/T2 | `FIXTURE_TESTED` / `MERGED` | M–L | Clinic offline fixture exists; provider-side consumer missing per prep |
| **P4-4** | P4 drills G07/G08/G12/G13 | Run drill G07 (provider down) on TEST | **DeepSeek** | T1, T2, T3 + scope lock (G07-P7) | `VERIFIED_TEST` (REAL_TEST evidence) | M (drill) | Drill spec + browse baseline BUILT; Q3b script `g07-outage-drill.mjs` + expected table, dry-run 21/21 BLOCKED |
| **P4-5** | P4 | Run drill G08 (Reading A: Hub/Pharmacy Switch e2e with Clinic stopped) | **DeepSeek** (runs) | **T6 prerequisites G08-P1…P8** + T3 | `VERIFIED_TEST` (REAL_TEST evidence) | XL prerequisite chain; S–M drill once ready | Scope locked = Reading A; Reading-A harness `g08-flow.mjs` BUILT, dry-run 11/11 BLOCKED; Hub readiness inventory done |
| **P4-6** | P4 | Run drill G12 (Control Center outage / LKG flags) on TEST | **DeepSeek** | T5 + T3 + stale-override decision | `VERIFIED_TEST` (REAL_TEST evidence) | M–L | Runbook prep done; Q3b script `g12-control-center-drill.mjs`, dry-run 21/21 BLOCKED; provider LKG not delivered |
| **P4-7** | P4 | Run drill G13 (deploy order and rollback) on TEST | **DeepSeek** runs; coordinator dispatches | T7 + T3 | `VERIFIED_TEST` (REAL_TEST evidence) | L | Q3b script `g13-deploy-rollback-drill.mjs`, dry-run 14/14 BLOCKED; independent deployables/N-1 artifacts not in place |
| **P4-8** | P4 | Provider N-1 release readiness + N/N-1 signed-port contract fixtures | ab6e41e2 | T7 | `MERGED` / `DEPLOYED_TEST` | M | Not started; provider N-1 digest + contracts needed by P4-7 |
| **P5-4** | P5 55-row list | Before/after X1/X3/X5 re-scan after `PROVIDER ZONE REMOVED` | **DeepSeek** | T1 (post-#465-merge heads) | `MERGED` (docs) | S | Split + refresh exist (pre-merge): 1959→4 at #465 head `b409e0c2`; 55/55 vanished; post-merge re-scan pending |
| **P5-5** | P5 | Marketplace-side cluster PRs, one per cluster | aa724 | T1 + coordinator cluster confirmation | `MERGED` / `FIXTURE_TESTED` | XS–S (likely empty) | Split: 0 independent rows / 0 fix PRs; coordinator decision (a) 22 Dec: clusters = none. **Confirm vacuous scope** |
| **P5-6** | P5 | Remaining provider/package clusters + closure verification | ab6e41e2 (fixes) + **DeepSeek** (re-scan) | T1 + fixes | `MERGED` + final scan report | S–M | Residuals outside the 55: 1× X1 `kiorly` (origin found, manifest-drop proposal pending) + 3× X5 `partnerIntakeNonce` (provider-side, refs sent) |
| **P6-4** | P6 V21 Nursing/Physio | Prove reusable tooling on final separated heads (dry-run only) | **DeepSeek** | T0 (+ T1/T2 heads) | `MERGED` / `FIXTURE_TESTED` | S | Scanner/triage tooling exists; refresh run done at pre-merge heads; V21 code stays held |
| **P6-5** | P6 | Registry onboarding template dry-run against real provider-repo layout | aa724 | T0 | `FIXTURE_TESTED` | M | P6 Start-now row 2 (multi-repo dry-run fixtures) not delivered (owner aa724); V20.1 §18 |
| **P6-6** | P6 | Package entry-point map for future Nursing/Physio reuse | ab6e41e2 | T0 | `BUILT` (docs) | M | Playbook maps V20.1 gates 01–22 (22/22) incl. §08 platform classification rule; entry-point table not produced |

**Counts:** rows **20** = DeepSeek-only **10** (P1-4, P2-4, P2-5, P3-4, P4-4, P4-5, P4-6, P4-7, P5-4, P6-4) + shared-with-DeepSeek **1** (P5-6) + other-owner **9** (P1-5 aa724, P1-6 ab6e41e2, P2-6 aa724+ab6e41e2, P3-5 aa724, P3-6 ab6e41e2, P4-8 ab6e41e2, P5-5 aa724, P6-5 aa724, P6-6 ab6e41e2). **All 20** need T0. **16** also name at least one further condition beyond T0 (routed host, zone removed, window, founder gate, provider LKG, G08 prerequisites, N/N-1 deployables, prior row/fix); **4** depend on T0 alone as a gate — P4-8, P6-4, P6-5, P6-6 (P4-8's output then enables P4-7). The per-row fields below are the authoritative list.

---

## 3. Per-row checklists

Legend: `[x]` = artefact/input already exists in the repo or workspace as recorded by the cited doc; `[ ]` = still to do at/after trigger. Nothing below was run by this task.

### 3.1 P1 — Control Center recovery A–G

#### P1-4 — Re-run ws-B authenticated crawl and ws-G qualification through the routed host
- **Plan:** §4 P1 After row 4 (line 91). **Owner:** DeepSeek (sole). **Target label:** `VERIFIED_TEST`.
- **Acceptance test (plan):** "Crawl manifest lists every route family with status and answerer; 0 unattributed 200 claims; gated flows BLOCKED with gate id; evidence JSON/PR merged exact-head green."
- **Trigger:** T0 + T2 (routed host; Caddy split `KX_PROVIDER_SPLIT=on` live; attribution requires the provider container to answer provider paths — validity improves once T1). **Size guess:** L.
- **Existing coverage:** `phase2-p1-rebaseline-ledger-2026-12-21.md` (7/7 WS rows; 5/7 need re-run: B, G via routed host, C via ports, E/F on routed provider pages; A holds; D holds with flag-inventory delta) · `phase2-p1-recovery-spec-triage-2026-12-21.md` (7/7 recovery tests unaffected marketplace-owned; 0 provider imports) · `phase2-p1-provider-parity-inventory-2026-12-21.md` · `test-verification-matrix-2026-12-21.md` (route families table) · `attribution-method-investigation.md` (eth0 counter method, `attr_probe.sh`) · `g06-business-addendum-2026-12-21.md` (precedent: specialties/care-types 200 with api stopped; attribution verified as method) · `g06-otp400-investigation.md`.
- **Prep checklist:**
  - [x] Workstream coverage table (B, G and the 5/7 re-run set) exists in the ledger.
  - [x] Attribution method + script documented; reference magnitudes recorded (N=10 cache-busted GETs; provider tx +34,230 B for 10× specialties, +25,691 B for 10× care-types; api +7,710 B for 10× health/ready).
  - [x] Route-family list with expected answerers and synthetic inputs (matrix §Route families).
  - [x] Known gated flows + gate id: provider sites / widget / onboarding / CLINIC_LINK booking behind `PROVIDER_SITES_ENABLED` (G09); MFA/TOTP roles.
  - [ ] Open: locate/confirm the **ws-B authenticated crawl harness** and **ws-G qualification harness** suite names/commands in `mshall/kiorly-marketplace` (`Docs/recovery/**`, `tools/qualify/**`) at the separated head — `UNVERIFIED-from-doc` here (external repo not inspected in this task).
  - [ ] Open: synthetic non-MFA session(s) for the crawl (mock-SMS helper `/tmp/g09-login.mjs +201000001001`; token 15-min TTL — never commit/print token); egress only after coordinator capacity note for accounts.
  - [ ] Open: crawl manifest with per-route `status`, `answerer`, `x-cache`, `bodyBytes`, timestamp, build id; gated rows `BLOCKED` + gate id + observed 403 `FEATURE_DISABLED`.
- **Run inputs (future):**
  - **Fixture:** synthetic patient `+201000001001` (mock-SMS login helper; role `patient`, `otp` amr); public GETs need none; synthetic provider `cmwz8mp23000943l885zkhuqr`, typeId `cmwz8motm000343l8hkjeqsnp` for slots.
  - **Command:** read-only `curl -s https://admin.test.kiorly.com/build-id.json`; per-route cache-busted GETs to `https://api.test.kiorly.com/api/v1/...`; eth0 counters via SSM host `i-0823d9ef0bcda4a52` (account `990597228737`, `eu-central-1`) around N=10 probes per README method; harness commands per marketplace `Docs/recovery` (confirm).
  - **Expected values (reference from docs; re-baseline in window):** specialties 200 ~2813 B, care-types 200 ~479 B, health/ready 200 18 B (control, api-answered), `me/profile` 200 ~376 B (Bearer), availability/decision?market=EG 200 ~170 B (`no-store`); provider-only families expected answerer `kx-test-platform-provider-1`; marketplace-owned families answerer marketplace container (plan says `kx-test-platform-api-1`; live preflight resolves actual handler). 200 alone is never attribution.
  - **Evidence file:** new JSON/PR merged exact-head green; proposed `_docs/service-separation/` or marketplace `Docs/recovery/evidence/` path to confirm with coordinator (plan does not fix a filename).
- **Blockers:** T0; T1/T2 (attribution/routing); `DEFECT-07` OPEN (marketplace handles not served → provider booking fails); `DEFECT-01/02/03/04/06` UNVERIFIED until two-service job green; founder-gated flows stay `BLOCKED`; CloudFront `Hit` caveat on some HTML paths; no durable per-request attribution.

#### P1-5 — ws-C data, revenue feed and provider revenue via provider ports
- **Plan:** §4 P1 After row 5 (line 92). **Owner:** **aa724** (not DeepSeek). **Target label:** `FIXTURE_TESTED` / `MERGED`.
- **Acceptance test (plan):** "growth-rewards S4 + fail-closed case, export/deletion and attribution suites green in the two-service job; no cross-DB transaction; revenue totals reconcile against the independent oracle."
- **Trigger:** T0 + T2 (two-service job on separated runtime). **Size guess:** L.
- **Existing coverage:** `phase2-p1-rebaseline-ledger-2026-12-21.md` row C (ws-C follow-ups: backend-components #13 → `306643ef` MERGED; marketplace #466 → `78a453b4` MERGED; `ws-c-data.int.spec.ts`; oracle design) · `phase2-p1-recovery-spec-triage-2026-12-21.md` (recovery tests unaffected) · `stage4-spec-triage-2026-12-21.md` · `DEFECTS-provider-split-2026-12-21.md` (DEFECT-01/02/03/04 keyed handles).
- **Prep checklist:**
  - [x] Dependency map (plan §4(a)): provider data only via handles (`SVC.patientData.exportFor`, keyed anonymisation/attribution correction, `providerRegistry.check/assertEligible`); no cross-DB Prisma transaction; reward issuance fail-closed via provider booking read port.
  - [x] Known blocker owner split: DEFECT-06/07 are package/provider, not recovery.
  - [ ] Open (aa724): identify the exact suite commands/files for growth-rewards S4, fail-closed, export/deletion, attribution, and oracle reconciliation in marketplace; run in two-service job; record totals.
  - [ ] Open: DEFECT-07 marketplace handles exposure so provider bookings no longer 503.
  - [ ] DeepSeek only supports with read-only ledger facts; does not edit marketplace.
- **Run inputs (future):** fixture = synthetic patient/provider seeded records; command = marketplace two-service job (per repo CI config); expected = all named suites green, no cross-DB tx, oracle totals equal feed totals; evidence file = marketplace PR/test output JSON + ledger row update (path owned by aa724).
- **Blockers:** T0/T2; DEFECT-07 OPEN; aa724 capacity (#465).

#### P1-6 — Provider-owned recovery surfaces and Help Center parity
- **Plan:** §4 P1 After row 6 (line 93). **Owner:** **ab6e41e2** (not DeepSeek). **Target label:** `MERGED`.
- **Acceptance test (plan):** "Provider repo tests green; every provider-owned hook/article target listed in ownership registry; routed deep links resolve."
- **Trigger:** T0 + T2 (provider routed). **Size guess:** M–L.
- **Existing coverage:** `phase2-p1-provider-parity-inventory-2026-12-21.md` (28 recovery-relevant provider-routed checks: 22 static provider-repo equivalents, **6 gaps** — provider-page UX/a11y capture, provider admin authz/security regression, recovery qualification harness, Help Center hooks, non-runnable/duplicated ops+web view sources) · `phase2-p2-g01-provenance-map-2026-12-22.md` (36/36 Clinic guides are Clinic-owned, 0 provider-owned — scope input for "provider flows") · `kfb-bundle-validation-2026-12-21.md`.
- **Prep checklist:**
  - [x] Parity table covering every recovery-relevant deleted provider-zone module (22/6 split).
  - [x] Ownership/help-hook target list drafted from parity gaps.
  - [ ] Open (ab6e41e2): provider-side inventory/help hooks in provider repo; Help Center articles for provider flows repoint to new routes; registry rows; routed deep-link check.
  - [ ] Reuse the **single KFB/Help screenshot pipeline** (P2) — do not fork a second capture path.
- **Run inputs (future):** fixture = provider repo routes + Help Center article targets; command = provider CI (incl. `no-copies`); expected = green + registry coverage + deep links resolve through routed host; evidence file = provider PR + ownership registry update.
- **Blockers:** T0/T2; provider CI `no-copies` red until #465 lands (per prep); provider/package PR hold; provider deploy blocked on `AWS_DEPLOY_ROLE_ARN`/IAM per prep.

---

### 3.2 P2 — KFB_VISUAL_GUIDES

#### P2-4 — Capture all 9 guides × 4 locales = 36 articles against the routed TEST host
- **Plan:** §5 P2 After row 4 (line 134). **Owner:** DeepSeek (sole). **Target label:** `VERIFIED_TEST`.
- **Acceptance test (plan):** "`cli.mjs bundle` exits 0 with 0 issues (was 68 `missingScreenshot`); KFB G07 4/4 web cells PASS; KFB G19 4/4 web PASS; KFB G08 12/12 PASS where frames exist; coverage rows move from NOT_RUN to RUN."
- **Trigger:** T0 + T2. **Size guess:** L.
- **Existing coverage:** **ws #478 → `e0c4067b`** (P2 Start-now row 1 MERGED): capture harness prerequisites — `capture/src/{fixture,registry,inputs,cli,harness}.mjs`, schema `training-org.schema.json` + 4 new schemas, synthetic demo fixture, clinic inputs `capture/clinic/{kfb.capture.json,fixtures/training-clinic.json,scenarios/invite.json,registry/selectors.clinic.json,inputs/{registry,contexts,routes}.json}`, `acceptance/run.mjs` input defaults; selector registry **31 entries covering all 9 Clinic guides**; 4 inputs loaders/schemas. Offline tests 12/12 (52/52 with non-Playwright suites); Playwright suites not run (@playwright/test absent) → **browser path UNVERIFIED**. Acceptance with Clinic config: **209 PASS / 60 FAIL / 12 UNVERIFIED / 7 NA**; KFB G05/G21 PASS, G15 FAIL (unmetPrerequisite), G20 UNVERIFIED. Arabic imageRefs fixed #476. `phase2-p2-g01-provenance-map-2026-12-22.md` (36/36 Clinic-owned; deep-link fixes). `kfb-bundle-validation-2026-12-21.md` (r2 8-guide baseline: **68 `missingScreenshot`** = 17 imageRefs/web locale × 4; 9th guide adds its own unmeasured count; bundle validation FAIL; acceptance 288 = 185/48/48/7; coverage 604 rows covered 0).
- **Prep checklist:**
  - [x] Synthetic login/storageState fixture path (`users[].session`, isolated contexts, synthetic-* only; never commit token/storageState).
  - [x] `data-kfb-id` selector registry (31 entries, all 9 guides) + registry loader; 4 inputs wired (`--registry`, `--contexts`, `--capture-config`, `--routes`).
  - [x] Arabic RTL imageRefs split done (#476).
  - [x] Provenance map for 36 articles + 20 mismatch deep-link corrections known.
  - [ ] Open: Playwright browser capture actually runs on TEST with @playwright/test available in the runner; per-locale fresh synthetic sessions; `screenshots/manifest.json` images + checksums.
  - [ ] Open: capture against **routed TEST host**; gated steps (provider sites / widget / onboarding / CLINIC_LINK, `PROVIDER_SITES_ENABLED`) recorded `BLOCKED` with gate id, never passed.
  - [ ] Open: native cells (ios/android) remain FAIL without native units — not in this row's pass set.
- **Run inputs (future):**
  - **Fixture:** synthetic Clinic training-org fixture + synthetic session per locale; guides `_docs/kfb-guides/bundles/clinic/guides/*.json` (9 guides × 4 locales).
  - **Command (workspace, per plan/row 1 mail):** `node platform/kfb-guides/src/cli.mjs bundle …` (bundle validation) and `node platform/kfb-guides/acceptance/run.mjs …` with Clinic capture config; exact flags in the #478 doc/README and Q3b-style scripts (not executed here).
  - **Expected values:** `cli.mjs bundle` exit 0, **0 issues**, specifically 0 `missingScreenshot` (was 68 at 8 guides); KFB G07 4/4 web PASS; KFB G19 4/4 web PASS; KFB G08 12/12 where frames exist; coverage rows RUN (not NOT_RUN). Reference pre-trigger with Clinic config: 209/60/12/7 (G15 FAIL unmetPrerequisite, G20 UNVERIFIED).
  - **Evidence file:** `kiorly-workspace` `platform/kfb-guides/**/screenshots/manifest.json`, `acceptance-report.json`, coverage report + merged PR; Clinic tally note under `_docs/service-separation/`.
- **Blockers:** T0/T2; Playwright browser path unverified; founder gate blocks provider-sites/widget/onboarding/CLINIC_LINK steps → `BLOCKED`; native units missing; captures may need fresh synthetic sessions per locale; CDN/SPA fallback; coordinator must confirm runner has @playwright/test.

#### P2-5 — Re-run KFB acceptance on the 9-guide bundle with full inputs; publish new tally
- **Plan:** §5 P2 After row 5 (line 135). **Owner:** DeepSeek (sole). **Target label:** `VERIFIED_TEST`.
- **Acceptance test (plan):** "288 gate results classified in `acceptance-report.json`; UNVERIFIED 48 driven down by supplied inputs (PASS/FAIL, never skipped-as-pass); new tally report merged exact-head green."
- **Trigger:** T0 + T2 + P2-4 captured frames (or at least full inputs; UNVERIFIED 48 driven down by inputs, PASS only with real captures at owning surface). **Size guess:** M.
- **Existing coverage:** #478 inputs loaders/schemas wired; acceptance/run.mjs input defaults; reference tally r2 **185 PASS / 48 FAIL / 48 UNVERIFIED / 7 NA** at 8 guides / 288 results / coverage denominator 604 covered 0; #478's Clinic-config run 209/60/12/7 is a *different* pre-trigger measurement (not the new tally; do not equate). 9-guide head has 36 articles; no full acceptance re-run recorded there.
- **Prep checklist:**
  - [x] Reference baseline numbers + failing-gate breakdown (G02×12 coverage, G04×8, G07×4, G08×12, G14×8, G19×4; UNVERIFIED G05/G15/G20/G21×12; NA G10/G11; native 32/48 FAILs).
  - [x] Inputs loaders wired (`--registry`, `--contexts`, `--capture-config`, `--routes`).
  - [ ] Open: run 288-gate acceptance on the **9-guide** bundle with full inputs at the triggered head; classify every UNVERIFIED as PASS/FAIL (never skipped-as-pass).
  - [ ] Open: publish new tally report vs 185/48/48/7 and coverage denominator 604/covered 0; say "r2 came from 8 guides"; native 32/48 FAIL stay FAIL unless native units exist; no whole-surface NA without justification.
  - [ ] Open: PR exact-head green merged.
- **Run inputs (future):** fixture = same bundle + captured screenshots manifest + inputs; command = `acceptance/run.mjs` with full inputs (per #478 README); expected = 288 gate results classified, UNVERIFIED down (ideally 0), FAILs honest; evidence file = `acceptance-report.json` + new `_docs/service-separation/phase2-p2-acceptance-<utc>.md` report PR.
- **Blockers:** T0/T2; depends on P2-4 frames for PASS; native units gap; gated steps `BLOCKED`; no PASS from declaration/dry-run.

#### P2-6 — Route parity for guide deep links and provider-owned hooks
- **Plan:** §5 P2 After row 6 (line 136). **Owner:** **aa724** (marketplace links) and **ab6e41e2** (provider hooks) — not DeepSeek. **Target label:** `VERIFIED_TEST` / `MERGED`.
- **Acceptance test (plan):** "Deep links 100% resolve (or BLOCKED with gate id); provider repo CI green; ownership registry lists the hooks."
- **Trigger:** T0 + T2. **Size guess:** M.
- **Existing coverage:** `phase2-p2-g01-provenance-map-2026-12-22.md/.json`: 36/36 Clinic-owned (`apps/web/src/app/router.tsx` in `kiorly-clinic`, not marketplace/provider); **16/36 MATCH, 20/36 MISMATCH** (recorded deep link vs declared route: `/legal`→`/legal/:docId` L193; `/check-in`→`/check-in/:token` L214; `/invite`→`/team` L283; `/sign-in`→`/forgot-password` L218; `/reset`→`/reset-password` L219); selector registry 31/31 `presentInProduct:false` at the #478 read; provider-owned guides 0/36.
- **Prep checklist:**
  - [x] Deep-link fix list (5 guides × 4 locales) with real routes + line numbers.
  - [x] Ownership split: all guide pages Clinic/marketplace; provider-owned hooks only if a provider-served guide exists (none recorded).
  - [ ] Open: confirm with coordinator which repo owns the 20 mismatched deep links (provenance says kiorly-clinic `router.tsx`, while plan row says aa724 marketplace links — reconcile owner before edits).
  - [ ] Open: route deep links through `https://api.test.kiorly.com` / product hosts and record attribution; 403 gated routes → `BLOCKED` with gate id, not broken link; SPA deep links behind CloudFront need fallback check.
  - [ ] Open: provider-owned `data-kfb-id` hooks + ownership registry rows (provider repo CI green).
- **Run inputs (future):** fixture = 36 matrix rows' deep links + 31 selector ids; command = HTTP GET through routed TEST host (cache-busted) with status/redirect/answerer; expected = 100% resolve or BLOCKED-with-gate; evidence file = parity report in `_docs/kfb-guides/` or `_docs/service-separation/` + PRs.
- **Blockers:** T0/T2; owner reconciliation (aa724/ab6e41e2 vs kiorly-clinic router); founder gate for gated routes; CloudFront fallback; hooks on provider pages require provider repo work.

---

### 3.3 P3 — French/Spanish rollout (`KIORLY_I18N_FR_ES`)

#### P3-4 — Routed fr/es verification through `api.test.kiorly.com` with attribution
- **Plan:** §6 P3 After row 4 (line 177). **Owner:** DeepSeek (sole). **Target label:** `VERIFIED_TEST`.
- **Acceptance test (plan):** "Per route family × locale: status, detected locale marker, answerer; 0 unattributed claims; every matrix row accounted for (PASS/FAIL/BLOCKED)."
- **Trigger:** **T0 + T4** ("only once the founder gate is recorded"; plan §6 opening: founder gate + `SITE_SERVED_LOCALES` on the test API) + T2. **Compound — do not run before the gate is recorded.** **Size guess:** M–L.
- **Existing coverage:** `phase2-p3-locale-baseline-2026-12-22.md/.json` (Start-now row 1: **33** matrix rows = 7 Clinic, 11 patient/public/business/account, 9 provider/API, 6 other-product; **113** page/API + **15** asset + **3** Accept-Language probes; build `78a453b4` unchanged; `/fr` `/es` on `test.kiorly.com` → 200, 43,230 B, `<html lang="ar" dir="rtl">`, byte-identical to `/`; `/en` 43,035 B en/ltr; `SITE_SERVED_LOCALES` unset per docs; lazy French chunks present: patient `catalog.fr-BZKC7OkI.js` 200 229,473 B, Clinic `fr-BZj-DlVz.js` 200 365,853 B; provider-site robots 403 `PROVIDER_SITE_SEO_ENABLED` — docs said `PROVIDER_SITES_ENABLED`, reconcile) · `phase2-p3-startnow-prep-2026-12-21.md` (ownership matrix rows M1–M5 and further rows in §3.3, prepared baseline spec B1–B9, source gaps: embedded Passport portal/Patient 360 locale buttons don't read flags; admin `marketStrings()` bypass; API renders fr/es additively) · `g06-business-addendum` / attribution method.
- **Prep checklist:**
  - [x] 33-row ownership matrix + flags-off baseline (VERIFIED_TEST baseline only, not fr/es verified).
  - [x] Per-route expected localized markers when gate opens + fallback rule when flag OFF.
  - [x] Attribution method (eth0 counters, N=10, `x-cache: Miss`) and reference magnitudes.
  - [ ] Open: **confirm founder gate status** — is the 22 Dec decision (`20261222T2005Z-…-FOUNDER-DECISION-9-FLAGS.md`: open 9 flags via code default `UNMANAGED_DEFAULT_ON` on unmanaged TEST, incl. `platform.i18n_fr/es`) the "founder gate recorded" for this row, and were the flags actually deployed + `/flags` verified on TEST? If no → record `BLOCKED`, never PASS.
  - [ ] Open: coordinator sets `SITE_SERVED_LOCALES` on the test API (until then `/fr` `/es` may still serve Arabic).
  - [ ] Open: provider-side catalogues + provider LKG evaluation (P3-2 ab6e41e2, P3-6) so provider-routed surfaces can show localized content.
  - [ ] Open: per route family × locale probe run with attribution; every one of 33 matrix rows accounted for as PASS/FAIL/BLOCKED.
- **Run inputs (future):**
  - **Fixture:** none for public GETs; synthetic session only if auth pages probed; cache-bust `?cb=<uuid>`.
  - **Command:** probe set per `phase2-p3-locale-baseline-2026-12-22.json` (page/API GETs to `test.kiorly.com`, `api.test.kiorly.com`, clinics/api hosts, sibling product hosts), each with unique `?cb=`; eth0 counters via SSM around N=10 per routed family; `curl -s https://admin.test.kiorly.com/build-id.json` before/after.
  - **Expected values:** ar/en/fr/es localized markers on owning surfaces when gate ON; correct fallback to default when flag OFF; `/fr` `/es` on `test.kiorly.com` currently Arabic (baseline, not verification); record status, `x-cache`, `<html lang dir>` or JSON locale fields, answerer per row; all 33 rows classified.
  - **Evidence file:** new `_docs/service-separation/phase2-p3-routed-verification-<utc>.md` + `.json` PR; baseline JSON untouched.
- **Blockers:** T0/T2; **T4 gate ambiguity** (founder decision message is addressed to `claude-flags-sweep`, managed vs unmanaged scope); `SITE_SERVED_LOCALES` unset; provider P3-2/P3-6 not delivered per docs; all fr/es text `MACHINE_DRAFT` + native/vendor holds (Held gate rows 7–8); CloudFront `Hit` observed despite cache-bust in baseline; never flip a flag.

#### P3-5 — Marketplace-owned fr/es routes intact after stage 4
- **Plan:** §6 P3 After row 5 (line 178). **Owner:** **aa724** (not DeepSeek). **Target label:** `MERGED`.
- **Acceptance test (plan):** "Marketplace i18n/web suites green and build emits fr/es chunks; two-service job green; regenerate any generated artefacts, no hand-merge."
- **Trigger:** T0 + T1 (stage 4 landed). **Size guess:** S–M.
- **Existing coverage:** `phase2-p3-locale-baseline-2026-12-22.md` (lazy fr/es chunks recorded: Clinic fr chunk, patient `catalog.fr*.js`; `/fr` `/es` baseline; flags off) · `phase2-p3-startnow-prep-2026-12-21.md` §3.5 source gaps · `stage4-spec-triage-2026-12-21.md` (53 candidates).
- **Prep checklist:**
  - [x] Baseline chunk observations and source gaps recorded.
  - [ ] Open (aa724): confirm i18n/web suites + build chunk emission post-stage-4; no provider-zone imports in i18n modules; two-service job green; regenerate generated artefacts (e.g. catalogs/inventories) rather than hand-merge.
  - [ ] DeepSeek supplies baseline numbers only; no marketplace edits.
- **Run inputs (future):** fixture = marketplace build at post-#465 head; command = marketplace i18n/web suites + build + two-service job; expected = green, fr/es chunks emitted; evidence file = marketplace PR checks + ledger row.
- **Blockers:** T0/T1; aa724 capacity; stage-4 conflicts in catalogue modules; generated files regenerate-only.

#### P3-6 — Provider-side locale flags evaluated from the LKG snapshot cache
- **Plan:** §6 P3 After row 6 (line 179). **Owner:** **ab6e41e2** (not DeepSeek). **Target label:** `FIXTURE_TESTED` / `MERGED`.
- **Acceptance test (plan):** "Provider tests: flag OFF → fallback; control-plane-down → last-known-good kept for ordinary flags, launch-locked held OFF when stale/expired; cache state observable without PHI."
- **Trigger:** T0 + T2 (+ T5 delivery). **Size guess:** M–L.
- **Existing coverage:** `LKG_FLAG_CACHE_AND_MARKETPLACE_CALLS.md` (LKG cache BUILT / FIXTURE_TESTED offline only) · Clinic `apps/api/src/feature-flags/{kiorly-flag-snapshot.service.ts,feature-flags.service.ts,ff-lkg-cache.node.test.ts}` (offline fixture) · `phase2-p4-startnow-prep-2026-12-21.md` §4.2 (provider-side consumer **NOT STARTED / gap**) · `phase2-p4-g08-g12-runbook-2026-12-21.md` §2 (G12 expectations) · `phase2-p6-extraction-playbook-2026-12-22.md` (shared package placement rule).
- **Prep checklist:**
  - [x] Expected cache states/behaviour documented (UNMANAGED/COLD/FRESH/STALE/EXPIRED; launch-locked OFF on cold/stale/expired; tamper ignored → COLD; ordinary flags last-good).
  - [x] Known DEFECT-05 leaf-module lesson (avoid port-config barrel cycle); shared cache code belongs in package not a copy.
  - [ ] Open (ab6e41e2): provider snapshot poll + persisted LKG cache evaluating `platform.i18n_fr/es` as ordinary flags (not env-only); tests cold/stale/expired/tamper/recovery; PHI-free `meta()`/logs observability.
  - [ ] Note: P4-6 (G12) depends on the same provider-side LKG consumer (P4 row 3) — coordinate delivery.
- **Run inputs (future):** fixture = provider unit/two-service fixture with snapshot + outage simulation; command = provider tests; expected = OFF→fallback; control-plane-down keeps LKG ordinary; launch-locked held OFF stale/expired; cache state observable without PHI; evidence file = provider PR + tests.
- **Blockers:** T0/T2; ab6e41e2 capacity/provider hold; unresolved platform vs backend-components placement; provider CI `no-copies` until #465 lands.

---

### 3.4 P4 — Separation drill evidence G07 / G08 / G12 / G13

#### P4-4 — Run drill G07 on TEST (provider container stopped; marketplace browses honestly)
- **Plan:** §7 P4 After row 4 (line 219). **Owner:** DeepSeek (sole). **Target label:** `VERIFIED_TEST` (REAL_TEST evidence).
- **Acceptance test (plan):** "`evidence/G07-<utc>.json` kind REAL_TEST: every expected/actual matches (honest unavailable for provider-only routes, marketplace browse 200), skipped 0, gated flows BLOCKED with gate id; coordinator records the gate row."
- **Trigger:** T0 + **T1** (`PROVIDER ZONE REMOVED | sha`) + **T2** (`provider routed on TEST`) + T3 approved outage window + scope lock G07-P7 + preflight READY. **Size guess:** M for the drill. **Ledger state:** G07 **BLOCKED** (depends G02+G05).
- **Existing coverage:** `phase2-p4-g07-drill-spec-2026-12-22.md` (BUILT spec: gate definition, preconditions G07-P1…P11, route-family expected matrix, honest-unavailable definition, injection/restore SSM commands — not executed, eth0 attribution, evidence JSON skeleton, PASS criteria, hazards) · `phase2-p4-g07-browse-baseline-2026-12-22.json` (VERIFIED_TEST baseline on build `78a453b4`: `GET /api/v1/me/profile` 200 376 B; `GET /api/v1/availability/decision?market=EG` 200 170 B LIVE/bookingOpen true; `GET /api/v1/bookings?limit=1` 200 9601 B provider-routed via `@provider_unresolved` — plan's example corrected) · **Q3b (ws #482 MERGED `cac2fa45`/head `90f91d9a`)**: `platform/test/separation-drills/{drill-gating.mjs, drill-core.mjs, g07-outage-drill.mjs + .config.json}`, `_docs/separation-drills/phase2-q3b-g07-g12-g13-prep-2026-12-22.md`, `_docs/separation-drills/expected/g07-expected-status.json`, `evidence/G07-dryrun-2026-12-22.json` (dry-run 21/21 BLOCKED, exit 2, kind DRY_RUN, passClaimed false; 70/70 tests pass) · `phase2-p4-startnow-prep-2026-12-21.md` §5.1 · `attribution-method-investigation.md` · `test-verification-matrix-2026-12-21.md` · `g06-business-addendum-2026-12-21.md` (G06 precedent PARTIAL).
- **Prep checklist:**
  - [x] Spec + preconditions + expected matrix + honest-unavailable definition.
  - [x] Read-only marketplace browse baseline recorded.
  - [x] Q3b drill script, expected table, dry-run JSON (21/21 BLOCKED, 0 PASS).
  - [x] SSM stop/start method documented (stop **only** `kx-test-platform-provider-1`; `sudo docker stop`/`start` via `AWS-RunShellScript` on `i-0823d9ef0bcda4a52`).
  - [ ] Open: trigger/preconditions G07-P1…P11 all true at preflight (record mailbox refs/time); preflight `--gate G07 --expect <buildId> --json` READY.
  - [ ] Open: coordinator scope lock — Phase 2 row 4 route-family scope vs DS-1 full scope (read-model/booking "unavailable, retry"/recovery reconciliation); if full scope locked, parts are `BLOCKED/PARTIAL`.
  - [ ] Open: approved window + restore owner; confirm actual marketplace container behind default handler (plan says `kx-test-platform-api-1`; live main routes default to `platform-marketplace:4010` → `kx-test-platform-marketplace-1`).
  - [ ] Open: run → evidence → coordinator gate row.
- **Run inputs (future):**
  - **Fixture:** synthetic patient `+201000001001` (Bearer `me/profile`, `bookings`), public `availability/decision?market=EG`; optional routes `providers/{id}/view`, `providers/{id}/slots?typeId=…` (provider `cmwz8mp23000943l885zkhuqr`, typeId `cmwz8motm000343l8hkjeqsnp`), `/api/v1/search`, `/api/v1/me/care/bookings` only if in locked list.
  - **Command:** `node platform/test/separation-drills/test-preflight.mjs --gate G07 --expect <buildId> --json`; then Q3b `g07-outage-drill.mjs` record mode per Q3b doc (refuses until trigger/prereqs/window/observations/preflight present); attribution via eth0 per `attr_probe.sh`; `curl -s https://admin.test.kiorly.com/build-id.json` before/after.
  - **Expected values:** provider-only families (`/api/v1/specialties`, `/api/v1/care-types`): honest **5xx** (502/503/504 as observed) with non-empty error body, no 2xx/business payload, answerer none (provider `Exited`); marketplace-owned browse (`/api/v1/me/profile` 200 ~376 B; `/api/v1/availability/decision?market=EG` 200 ~170 B, `cache-control: no-store`): **200** from marketplace-owned container; control `/api/v1/health/ready` 200 18 B attributed to marketplace container; `x-cache: Miss from cloudfront` on cache-busted probes; reference eth0 deltas 10×: specialties provider +34,230 B/api 0, care-types +25,691 B/0, health/ready api +7,710 B/provider 0. Gated flows (provider-sites robots 403 `FEATURE_DISABLED` `PROVIDER_SITES_ENABLED`, CLINIC_LINK, widget, onboarding) → `BLOCKED` with gate id. Restore provider, confirm build unchanged, cleanup recorded, `skipped` 0.
  - **Evidence file:** `kiorly-workspace` `_docs/separation-drills/evidence/G07-<utc>.json` (kind `REAL_TEST`, `mockOnly:false`, environment AWS TEST, 40-hex buildId, checks with name/request/observed/expected/ok, verdict, cleanup) — run via Q3b script; PR merged exact-head green.
- **Blockers:** T0/T1/T2/T3; scope lock (G07-P7); Caddy `lb_policy first` fallback to platform-api could answer provider paths → record FAIL/defect, never PASS; transient restore risk; one drill at a time; if DS-1 full scope locked → read-model/booking items unmet.

#### P4-5 — Run drill G08 on TEST (Reading A: Hub/Pharmacy Switch e2e with Clinic stopped)
- **Plan:** §7 P4 After row 5 (line 220). **Owner:** DeepSeek (runs; harness) — prerequisites owned by Hub lane / coordinator / Pharmacy / aa724 / ab6e41e2. **Target label:** `VERIFIED_TEST` (REAL_TEST evidence).
- **Acceptance test (plan):** "`evidence/G08-<utc>.json` kind REAL_TEST: flow completes/answers from provider side with marketplace stopped; skipped 0; gated steps BLOCKED; coordinator records gate row." **Superseded wording (founder 22 Dec, option B / Reading A):** stop Clinic; run a complete independent **Pharmacy Switch AND a second product migration through the Migration Hub**; Hub is the only writer of jobs/stages/checkpoints; no Clinic dependency; no provider-side subset substitute. The plan row's "provider side with marketplace stopped" wording must be reconciled in the gate record by the coordinator — record the locked wording in the artifact.
- **Trigger:** T0 + **T6**: scope lock delivered (Reading A), but prerequisites **G08-P1…P8** must be MET + T3 approved window + preflight READY. **Size guess:** XL prerequisite chain; S–M drill once ready. **Ledger state:** G08 **NOT_STARTED**.
- **Existing coverage:** `phase2-p4-g08-g12-runbook-2026-12-21.md` §1 (G08 definitions, prerequisites G08-P1…, candidate endpoints, PASS thresholds, evidence skeleton, blockers, rollback) · `phase2-p4-startnow-prep-2026-12-21.md` §3 (G08 readiness, scope conflict, scope-lock questions) · `phase2-p4-g08-hub-test-readiness-2026-12-22.md/.json` (clinic #420 → `31285753`/head `20ef978e`; Hub main `06432eb`; **EXISTS**: Node HTTP API `/health/live`, `/ready`, jobs/transition/lease, durable file journal, draft Prisma schema, kx-test host `i-0823d9ef0bcda4a52`, account 990597228737, eu-central-1, SSM doc `kx-test-deploy`, bucket `kx-test-deploy-990597228737`, role `kx-test-ci`, private host Postgres 16; **MISSING**: no Dockerfile/image CI, Hub absent from registry/compose/Caddy/deploy.sh whitelist, no PostgreSQL JobStore (memory/file only, migration SQL placeholder, no DB driver), `/ready` always 200, no buildId, binds 127.0.0.1:3040) · `phase2-p4-g08-clinic-single-writer-gap-2026-12-22.md/.json` (clinic #421 → `357eee1e`/head `4f85328e`: 16 `Mh*` write sites in `apps/api/src/migration-hub/migration-hub.service.ts`; only 2/16 map to existing Hub route at `06432eb`; no `MhCheckpoint` model; tasks C1–C9) · **Reading-A harness** (ws #481 → `4ef9f24a`/head `3cd8383a`): `platform/test/separation-drills/g08-flow.mjs` + `.config.json` + `.test.mjs`, `g08-proposal-a-probe.{mjs,config.json,test.mjs}` (old provider-side probe moved to a separate **non-G08** probe), preflight `--gate G08` reports BLOCKED naming unmet Reading-A prerequisites, `_docs/separation-drills/evidence/G08-readingA-dryrun-2026-12-22.json` (DRY_RUN, 11/11 steps BLOCKED with prerequisiteId, liveHubCalls 0), doc `phase2-p4-g08-reading-a-harness-2026-12-22.md`, 42 offline tests pass · `20261222T2000Z-…-G08-SCOPE-LOCK-READING-A.md`.
- **Prep checklist:**
  - [x] Scope locked by founder = Reading A (option B). Old proposal-A provider probe is NOT G08 evidence.
  - [x] Reading-A harness BUILT (g08-flow.mjs/config/tests; dry-run 11/11 BLOCKED with prereq ids; never PASS without real run).
  - [x] Hub TEST readiness inventory + gap register + minimal ordered task list; Clinic single-writer gap list C1–C9.
  - [ ] Open G08-P1: named Hub owner (OPEN; coordinator → founder; V11 MH-SUP02).
  - [ ] Open G08-P2: Hub deployed on TEST with PostgreSQL store, own host/health/ready/build-id (NOT MET, L; may need founder admin session for tofu/AWS).
  - [ ] Open G08-P3: Clinic stops writing Mh* (Hub client replaces prisma writes; single writer proven) (NOT MET, L).
  - [ ] Open G08-P4/P5: permitted auth role without MFA/TOTP named (UNPINNED) + Pharmacy adapter real synthetic import + second product adapter (NOT MET, L; today SCAFFOLD/fixtures only).
  - [ ] Open G08-P6: harness update (done as Reading-A harness) — keep dry-run only until prereqs met.
  - [ ] Open: coordinator-approved window + scope/wording lock + preflight READY; run → evidence → coordinator gate row.
- **Run inputs (future):**
  - **Fixture:** synthetic Pharmacy Switch dataset + second-product migration dataset; Migration Hub job/lease records; permitted synthetic non-MFA role; Hub endpoints from `kiorly-migration-hub` `apps/migration-api/src/http-app.ts` @ `06432eb`.
  - **Command:** `node platform/test/separation-drills/test-preflight.mjs --gate G08 --json` (currently BLOCKED naming unmet prerequisites); Reading-A `g08-flow.mjs` record mode per its README/doc (refuses while any prerequisite unmet).
  - **Expected values:** 11-step Reading-A matrix: stop Clinic container; Hub answers; Hub-only writer of jobs/stages/checkpoints; Pharmacy Switch completes + second product migration completes; gated steps BLOCKED with gate id; `skipped` 0; `liveHubCalls` > 0 only in real run; `passClaimed:false` in dry-run.
  - **Evidence file:** `kiorly-workspace` `_docs/separation-drills/evidence/G08-<utc>.json` kind `REAL_TEST`; dry-run artifact stays `G08-readingA-dryrun-2026-12-22.json` (not gate evidence).
- **Blockers:** T0/T3; G08-P1…P5 unmet (multi-day V11 programme, not same-day drill); Hub not deployed; two writers today; adapters scaffold only; auth role unpinned; wording drift vs plan row; phase order conflict (G08-P3 needs Hub lane + Clinic claim).

#### P4-6 — Run drill G12 (Control Center outage / last-known-good flags) on TEST
- **Plan:** §7 P4 After row 6 (line 221). **Owner:** DeepSeek (runs; harness) — prerequisite provider LKG owned by `ab6e41e2` (Start-now P4 row 3). **Target label:** `VERIFIED_TEST` (REAL_TEST evidence).
- **Acceptance test (plan):** "`evidence/G12-<utc>.json` kind REAL_TEST: ordinary flags keep last-good; launch-locked held OFF when stale/expired; no fail-open; recovery refreshes; flags left unchanged; skipped 0."
- **Trigger:** T0 + **T5** (row 3 provider signed snapshot consumer + persisted LKG delivered/deployed, CI green, PHI-free observability) + T2 + T3 approved window + wording lock (plan/LKG vs older DS-1/manifest) + stale-override decision. **Size guess:** M–L. **Ledger state:** G12 **NOT_STARTED**.
- **Existing coverage:** `phase2-p4-g08-g12-runbook-2026-12-21.md` §2 (G12 purpose, prerequisites, read-only preflight/endpoints, injection/probe phases A–D, acceptance/PASS thresholds, evidence skeleton, blocked items, hazards/rollback) · `phase2-p4-startnow-prep-2026-12-21.md` §4 (definitions/drift, provider LKG gap, endpoints, blockers) · `LKG_FLAG_CACHE_AND_MARKETPLACE_CALLS.md` · `attribution-method-investigation.md` · **Q3b (ws #482)**: `g12-control-center-drill.mjs + .config.json`, `_docs/separation-drills/expected/g12-expected-status.json`, `evidence/G12-dryrun-2026-12-22.json` (dry-run 21/21 BLOCKED, kind DRY_RUN, 0 PASS), Q3b doc.
- **Prep checklist:**
  - [x] Runbook + expected sequence + evidence skeleton; Q3b script + expected table + dry-run (21/21 BLOCKED).
  - [x] Offline LKG fixture exists in Clinic (`ff-lkg-cache.node.test.ts`) — offline only, never TEST/G12 PASS.
  - [ ] Open: provider-side LKG consumer (row 3, ab6e41e2) delivered/deployed with observable `cacheState`/`meta()`/logs thread PHI-free.
  - [ ] Open: wording/scope lock (plan/LKG vs DS-1 "shared dependencies/authorization expiry/restrict-only flag"); coordinator-approved window and isolation (stop `kx-test-platform-api-1` also takes marketplace + ops console down); restore owner; stale-window override decision (`KIORLY_FLAGS_MAX_STALE_MS` default 24 h cannot be waited out → only approved documented override or fixture expiry → else PARTIAL/BLOCKED, not PASS); cold-start / tamper procedures only if approved (never improvise container/volume deletion).
  - [ ] Open: preflight READY, run phases A–D, evidence, coordinator gate row.
- **Run inputs (future):**
  - **Fixture:** synthetic flags snapshot; provider-routed probes `/api/v1/specialties`, `/api/v1/care-types` + coordinator-locked flag-observable probe (no PHI, no launch-locked flag flipped to create signal).
  - **Command:** `node platform/test/separation-drills/test-preflight.mjs --gate G12 --expect <buildId> --json`; then Q3b `g12-control-center-drill.mjs` record mode per Q3b doc; SSM stop/start `kx-test-platform-api-1` via `AWS-RunShellScript` host `i-0823d9ef0bcda4a52`; eth0 counters N=10 cache-busted GETs.
  - **Expected values:** baseline with control plane UP: provider `cacheState: FRESH`, snapshot freshly polled; outage: specialties/care-types 200 from provider with bodies matching baseline (LKG ordinary flags preserved), control path unavailable, launch-locked OFF when stale/expired/managed-cold-start (observable via `launchLockedHeldOff`/state/logs), tampered cache ignored → `COLD`; restore: state returns `FRESH`, `refreshOk`, counters reset, flags unchanged, build id recorded; `skipped` 0; gated steps BLOCKED with gate id.
  - **Evidence file:** `kiorly-workspace` `_docs/separation-drills/evidence/G12-<utc>.json` kind `REAL_TEST`.
- **Blockers:** T0/T5/T3; provider LKG gap (critical); wording drift; 24 h stale window; provider deploy blocked (`AWS_DEPLOY_ROLE_ARN`/IAM); stopping api takes marketplace/ops down; tamper/cold-start invasive and likely not approved → PARTIAL/BLOCKED; mock/fixture evidence is not gate PASS.

#### P4-7 — Run drill G13 (deploy order and rollback) on TEST
- **Plan:** §7 P4 After row 7 (line 222). **Owner:** DeepSeek (runs; coordinator dispatches). **Target label:** `VERIFIED_TEST` (REAL_TEST evidence).
- **Acceptance test (plan):** "`evidence/G13-<utc>.json` kind REAL_TEST: both orders reach healthy N; rollback to N-1 healthy and smoke passes against N counterpart; every identity field (SHA, build id, image digest, tag, timestamp) recorded; skipped 0; coordinator records gate row."
- **Trigger:** T0 + **T7** (two independently deployable images/tags; release workflow inputs `provider_svc`, `provider_svc_sha`; N/N-1 signed-port contracts; provider N-1 image digest/rollback command from P4-8) + T3 (coordinator dispatch; one deploy at a time). **Size guess:** L. **Ledger state:** G13 **BLOCKED** (depends G02).
- **Existing coverage:** `phase2-p4-startnow-prep-2026-12-21.md` §5.2 (needs, blockers, docs/prep feasible now) · **Q3b (ws #482)**: `g13-deploy-rollback-drill.mjs + .config.json`, `_docs/separation-drills/expected/g13-expected-status.json`, `evidence/G13-dryrun-2026-12-22.json` (dry-run **14/14** BLOCKED, kind DRY_RUN, 0 PASS), Q3b doc; additive gate-aware trigger/prereq check in `test-preflight.mjs` for G07/G12/G13 · `phase2-p4-g08-g12-runbook-2026-12-21.md` §0 (common rules) · `test-verification-matrix-2026-12-21.md` (per-product smoke targets) · `phase2-p4-startnow-prep-2026-12-21.md` §5.2.
- **Prep checklist:**
  - [x] Q3b script + expected table + dry-run (14/14 BLOCKED, 0 PASS); preflight trigger/prereq check.
  - [x] Expected sequence documented: both orders provider→marketplace and marketplace→provider across N and N−1; rollback one service to N−1 while other stays N; record SHA, build id, image digest, tag, timestamp, health/readiness, smoke, rollback; expand-and-contract only; synthetic data undamaged; failed rollback = defect, not retry loop.
  - [ ] Open: two independent deployables + release inputs `provider_svc`/`provider_svc_sha`; N/N−1 signed-port contracts (P4-8 ab6e41e2); provider N−1 digest + rollback command.
  - [ ] Open: coordinator dispatch, approved window, deploy owner/role; preflight READY; run both orders + rollback; smoke against N counterpart; evidence; coordinator gate row.
  - [ ] Held gate row 10 (destructive schema rollback / production-like restore) stays out of scope.
- **Run inputs (future):**
  - **Fixture:** TEST synthetic data only; N and N−1 image tags/digests for marketplace + provider; per-product smoke URLs (`/api/v1/health/ready` etc. per matrix).
  - **Command:** `node platform/test/separation-drills/test-preflight.mjs --gate G13 --expect <buildId> --json`; Q3b `g13-deploy-rollback-drill.mjs` record mode per Q3b doc; deploy dispatch is coordinator-owned (not DeepSeek self-dispatch).
  - **Expected values:** both deploy orders reach healthy N; rollback to N−1 healthy and smoke passes against N counterpart; all identity fields recorded; signed-port N/N−1 compatibility both directions; skipped 0; gated steps BLOCKED.
  - **Evidence file:** `kiorly-workspace` `_docs/separation-drills/evidence/G13-<utc>.json` kind `REAL_TEST`.
- **Blockers:** T0/T7/T3; no independent provider artifact guaranteed per prep; provider TEST deploy blocked (`AWS_DEPLOY_ROLE_ARN` + IAM trust); N/N−1 contracts (P4-8) not delivered; coordinator dispatch required; one deploy at a time; destructive rollback held.

#### P4-8 — Provider N-1 release readiness and N/N-1 signed-port contract fixtures
- **Plan:** §7 P4 After row 8 (line 223). **Owner:** **ab6e41e2** (not DeepSeek). **Target label:** `MERGED` / `DEPLOYED_TEST`.
- **Acceptance test (plan):** "N-1 provider image digest + rollback command recorded; contract fixtures pass provider/package CI and are versioned against the marketplace pin; provider CI green."
- **Trigger:** T0 (this row produces T7's N-1 digest/contracts for P4-7). **Size guess:** M.
- **Existing coverage:** `phase2-p4-startnow-prep-2026-12-21.md` §5.2 (row 8 is the provider prerequisite for G13) · Q3b G13 script expects N−1 digest + rollback command (blocked meanwhile) · `phase2-p4-g08-g12-runbook-2026-12-21.md` §0/§3 (contract compatibility in signed port clients).
- **Prep checklist:**
  - [x] Requirement captured: keep N−1 provider image tag/digest deployable; record rollback command; contract fixtures for port ops crossing service versions; versioned against marketplace pin; signed port clients (not mutable branch refs).
  - [ ] Open (ab6e41e2): deliver N−1 digest + rollback command, contract fixtures in provider/package CI, provider CI green.
  - [ ] Open: hand digest/rollback command to DeepSeek/coordinator for P4-7.
- **Run inputs (future):** fixture = N/N−1 provider images + signed port contract fixtures; command = provider/package CI + contract fixtures; expected = CI green, fixtures pass, digest + rollback recorded; evidence file = provider release notes / `_docs/separation-drills/` digest record + CI run.
- **Blockers:** T0/T7; provider deploy blocked; ab6e41e2 capacity/provider hold; only ops actually exercised are proven.

---

### 3.5 P5 — 55-row engineering list (V20.1 §03)

#### P5-4 — Before/after re-scan after `PROVIDER ZONE REMOVED`
- **Plan:** §8 P5 After row 4 (line 263). **Owner:** DeepSeek (sole). **Target label:** `MERGED` (docs).
- **Acceptance test (plan):** "Same coverage layout; delta enumerated; non-empty scan; unclassified 0; before/after report merged exact-head green."
- **Trigger:** T0 + **T1** (`PROVIDER ZONE REMOVED | sha`; scan must run on **post-stage-4-merge heads**). **Size guess:** S.
- **Existing coverage:** `phase2-55-split-2026-12-21.md` (all 55 rows: 47 X3 + 8 X5; 0 independent; 55/55 already gone at #465 head `bc3a5818`; 15 row files; classes J 30/F 2/H 23) · `phase2-p5-refresh-2026-12-22.md/.json` (Q2a refresh at **pre-merge** heads #465 head `b409e0c2` + provider main `addcd9c`, workspace main `f73f4806`, manifest providerModules 36 incl. #479: violations **4** = X1 1 + X5 3 (X3 0); **55/55 vanished**, 0 remain; scan denominators marketplaceFiles 1087 / providerFiles 457 / providerOwnedFilesJudged 443; manifest 36/39/43 modules, 97/301 tables, bridgeDirs 19; ownership registry dirs 89, roots 102, files 1597, models 590, unclassified 0) · `stage4-spec-triage-2026-12-21.md`.
- **Prep checklist:**
  - [x] Reference "before" numbers 1959 (X1 31 / X3 1036 / X5 892 at marketplace `47c38c44` + provider `9d8d8451`) and 55-row split with same coverage layout.
  - [x] Scanner command + manifest + denominators demonstrated at pre-merge head (4 violations, 55/55 vanished).
  - [ ] Open: confirm `PROVIDER ZONE REMOVED` sha + provider main sha at re-scan; pin exact SHAs; re-run the same scanner command; publish `1959 → N` and `55 → (independent remaining + vanished/moved)` with each vanished row accounted for; unclassified 0; non-empty scan proof; before/after report PR exact-head green.
  - [ ] Open: manifest question — coordinator OK on dropping `kiorly` from providerModules (X1 origin found: renamed `kiorly-link` in `kiorly-backend-components` `2bf7432`); 3× `partnerIntakeNonce` provider-side refs (provider `e7d9bfb` service.ts:98/204/205) owned by ab6e41e2.
- **Run inputs (future):**
  - **Fixture:** fresh read-only worktrees/clones of merged marketplace main and provider main; manifest `scripts/provider-extraction/new-repo/extraction-manifest.json` at post-#479 workspace head.
  - **Command:** `node scripts/provider-extraction/cross-repo-check.mjs --marketplace <mkt> --provider <prov> --manifest <manifest> --limit 5000` (per refresh §1).
  - **Expected values:** same coverage layout; 55 rows vanish with each accounted; residuals outside the 55 classified (1 X1 + 3 X5 at pre-merge head); unclassified 0; non-empty scan; delta enumerated.
  - **Evidence file:** `_docs/service-separation/phase2-p5-after-zone-removed-<utc>.md` + `.json` (proposed) merged exact-head green.
- **Blockers:** T0/T1 (#465 merge; head moved during 21–22 Dec); manifest `kiorly` decision pending; provider-side `partnerIntakeNonce` fix owned by ab6e41e2; do not hand-edit counts.

#### P5-5 — Marketplace-side cluster PRs, one PR per cluster
- **Plan:** §8 P5 After row 5 (line 264). **Owner:** **aa724** (not DeepSeek). **Target label:** `MERGED` / `FIXTURE_TESTED`.
- **Acceptance test (plan):** "Per cluster: naming gate, route-classification lint, typecheck, prisma validate (where applicable), unit tests and the two-service job green; each row's evidence updated with SHA; no duplicate-guard / tree-gate violation."
- **Trigger:** T0 + T1 (stage 4 landed) + coordinator cluster confirmation. **Size guess:** XS–S — **likely vacuous**: split says 0 independent rows / 0 fix clusters / 0 fix PRs; coordinator decision (a) `20261222T1200Z`: "Clusters for the 55 rows = none. Confirmed. No fix PRs on marketplace main. Recompute X1/X3/X5 after PROVIDER ZONE REMOVED."
- **Existing coverage:** `phase2-55-split-2026-12-21.md` §6 (proposed independent fix clusters: none; 0 PRs) · `phase2-p5-refresh-2026-12-22.md` §4–§5 (55/55 vanished; 4 residuals outside the 55; no fix PRs opened).
- **Prep checklist:**
  - [x] Cluster analysis: no independent marketplace rows → no clusters/PRs.
  - [ ] Open: coordinator to confirm in the mailbox that P5-5 is **closed as vacuous** (0 clusters) after the post-merge re-scan, or name residual clusters if any remain; do not open pre-emptive PRs.
  - [ ] If any residual cluster is named: per-cluster PR with all gates + row evidence SHA.
- **Run inputs (future):** none unless a cluster is named; evidence file = coordinator closure note / ledger row.
- **Blockers:** T0/T1; cluster confirmation; aa724 capacity (if anything to do).

#### P5-6 — Remaining provider/package clusters + closure verification
- **Plan:** §8 P5 After row 6 (line 265). **Owner:** **ab6e41e2** (fixes) and **DeepSeek** (re-scan). **Target label:** `MERGED` + final scan report.
- **Acceptance test (plan):** "Final X1/X3/X5: outside-provider-dir findings 0 closed or each residual I with evidence; independent rows all closed with SHA; coverage denominator published."
- **Trigger:** T0 + T1 (post-merge heads) + provider/package fixes landed. **Size guess:** S–M.
- **Existing coverage:** `phase2-p5-refresh-2026-12-22.md/.json`: 4 residuals outside the 55 — 1× X1 `kiorly` (origin found, renamed `kiorly-link`, bc `2bf7432`; propose drop from manifest, needs coordinator OK) + 3× X5 `partnerIntakeNonce` (provider-side: provider `e7d9bfb` `apps/api/src/partner-onboarding/partner-onboarding.service.ts` :98, :204, :205; owner ab6e41e2); earlier `phase2-p5-refresh` and `phase2-55-split`; `stage4-spec-triage-2026-12-21.md`; `OWNER_ACTIONS.md`.
- **Prep checklist:**
  - [x] Residual list with file:line refs and owners.
  - [x] Final-report layout: outside-provider-dir findings 0 closed or each residual class **I** with technical evidence (never silence/exclusion); independent rows closed with SHA; coverage denominator published; empty scan forbidden.
  - [ ] Open (ab6e41e2): fix/route the 3 provider-side `partnerIntakeNonce` X5 refs (or justify as class I with evidence); provider/package clusters if any named.
  - [ ] Open (coordinator): manifest `kiorly` drop OK (to remove the X1 false/residual).
  - [ ] Open (DeepSeek): final re-scan on merged heads; publish closure report.
- **Run inputs (future):** fixture = final merged heads + manifest; command = same `cross-repo-check.mjs` command as P5-4; expected = 0 outside-dir findings closed or each residual class I with evidence; evidence file = final scan report `_docs/service-separation/phase2-p5-final-scan-<utc>.md/.json` + PRs.
- **Blockers:** T0/T1; provider fixes (ab6e41e2); manifest decision; false positives need technical evidence not silence.

---

### 3.6 P6 — V21 Nursing / Physio (held until V21 entry P1 to P5 accepted)

> **Even after T0, these rows are tooling hardening only — not V21 delivery.** Any V21 code movement / repo creation / schema change / refactor / infra change / deployment remains held behind T8 (Held-gate row 7). `KIORLY-V21-CLINICAL-SEPARATION` stays WAITING_FOR_MARKETPLACE_SEPARATION.

#### P6-4 — Prove reusable tooling on the final separated heads (dry-run only)
- **Plan:** §9 P6 After row 4 (line 304). **Owner:** DeepSeek (sole). **Target label:** `MERGED` / `FIXTURE_TESTED`.
- **Acceptance test (plan):** "Scans run with coverage denominator, unclassified 0, report merged; statement that no V21 repo/code/schema was touched."
- **Trigger:** T0 (dry-run only; run against the final separated marketplace + provider heads). **Size guess:** S.
- **Existing coverage:** `phase2-p6-extraction-playbook-2026-12-22.md/.json` (Q2b: 22/22 V20.1 gates 01–22 mapped to reusable artefacts/paths; BUILT docs) · `phase2-p6-v21-readiness-inventory-2026-12-22.md/.json` (P6 Start-now row 1: nurse API 60 src/27 tests/14 controllers/172 routes/22 models; physio 8 src/3 tests/4 controllers/43 routes/14 models; 84 models touched; 35 web files + 10 E2E; 44 domain flags + 15 shared; tooling gaps T1–T15 → gates 01–22) · `phase2-p5-refresh-2026-12-22.md` (scanner/triage run at pre-merge heads: denominators, 4 violations, unclassified 0) · `stage4-spec-triage-2026-12-21.md` · `V20_1_DIRECTIVE.md` §17 (reusable extraction tooling allowed now).
- **Prep checklist:**
  - [x] Tooling inventory/gap map T1–T15 and V20.1 gates 01–22 mapping.
  - [x] Scanner + manifest + triage already dry-run-able (refresh).
  - [ ] Open: at T0 run X1/X3/X5 scanner + stage-4 triage heuristics against the **final** separated marketplace + provider heads; publish coverage denominators; unclassified 0; report merged.
  - [ ] Open: explicit statement in report that no V21 repo/code/schema/tool was touched and that scanning marketplace/provider is tooling validation, not V21 extraction evidence.
  - [ ] Do not create a V21 repo, manifest entry, registry row or production V21 entry.
- **Run inputs (future):**
  - **Fixture:** final marketplace + provider heads (read-only snapshots) + extraction manifest at current workspace main; triage heuristic script per `phase2-p5-refresh` / `stage4-spec-triage` method.
  - **Command:** `node scripts/provider-extraction/cross-repo-check.mjs --marketplace <mkt> --provider <prov> --manifest <manifest> --limit 5000` (+ triage heuristic per stage-4 triage doc).
  - **Expected values:** coverage denominator published (marketplaceFiles/providerFiles/providerOwnedFilesJudged; manifest counts), unclassified 0, non-empty scan; no V21 artefacts.
  - **Evidence file:** `_docs/service-separation/phase2-p6-tooling-on-final-heads-<utc>.md/.json` (proposed) merged exact-head green.
- **Blockers:** T0; head drift; V21 code/repo/schema held (T8); private V21 directive not in repo (rely on published digest/queue note only).

#### P6-5 — Registry onboarding template dry-run against the real provider-repo layout
- **Plan:** §9 P6 After row 5 (line 305). **Owner:** **aa724** (not DeepSeek). **Target label:** `FIXTURE_TESTED`.
- **Acceptance test (plan):** "Template fixture over a copy of the provider-repo manifest passes the registry gate; negative cases fail; CI-time only, no runtime gate."
- **Trigger:** T0. **Size guess:** M.
- **Existing coverage:** V20.1 §18 (repository onboarding template + automated fitness checks, CI-time only) · P6 Start-now row 2 (`aa724`: ownership-registry multi-repo dry-run fixtures — not delivered as of docs read) · `phase2-p6-v21-readiness-inventory-2026-12-22.md` tooling gap list (registry discovery for new repos) · `phase2-p6-extraction-playbook-2026-12-22.md` §registry/§18.
- **Prep checklist:**
  - [x] Requirement + V20.1 §18 pointer.
  - [ ] Open (aa724): generic multi-repo registry dry-run fixtures (Start-now row 2) first; then onboarding template fixture over a copy of the provider-repo manifest, positive + negative cases (unclassified dir/model, duplicate owner, rename hides coverage), CI-time only; no V21 repo registered as existing; production registry unchanged.
- **Run inputs (future):** fixture = copy of provider-repo manifest; command = registry gate / CI negative tests (aa724 repo path); expected = positive fixture passes, negatives fail, CI-time only; evidence file = aa724 PR + tests.
- **Blockers:** T0; aa724 capacity; founder decision on new repos not taken; template must not register future Nursing/Physio repos.

#### P6-6 — Package entry-point map for future Nursing/Physio reuse
- **Plan:** §9 P6 After row 6 (line 306). **Owner:** **ab6e41e2** (not DeepSeek). **Target label:** `BUILT` (docs).
- **Acceptance test (plan):** "Table covers each shared module with class, owner and entry point; no new export that makes the platform a monolith."
- **Trigger:** T0. **Size guess:** M.
- **Existing coverage:** `phase2-p6-extraction-playbook-2026-12-22.md/.json` (V20.1 gates 01–22 mapped; §08 rule: `@kiorly/platform` must not become a shared monolith; classify shared modules library/contract/service/product-owned/dev-only; additive selective entry points) · `phase2-p6-v21-readiness-inventory-2026-12-22.md` · V20.1 §08 ADR unresolved (platform vs backend-components placement).
- **Prep checklist:**
  - [x] Classification rule + V20.1 §08 constraint documented.
  - [ ] Open (ab6e41e2): table of every `@kiorly/platform` / `kiorly-backend-components` module with class (library/contract/service/product-owned/dev-only), owner and selective entry point; no new export that makes platform a monolith; docs-only (provider/package code unchanged except docs if any).
- **Run inputs (future):** fixture = package module inventory at pinned package SHA; command = docs/table compilation (no runtime); expected = every shared module covered with class/owner/entry point; evidence file = provider/package docs PR.
- **Blockers:** T0; ab6e41e2 capacity/provider hold; unresolved platform vs backend-components ADR; no new monolith export.

---

## 4. Ready-to-run the minute the trigger is posted

> Everything here is a **future operator sequence**. Order inside each lane is deliberate; do not run a lane whose compound trigger is unmet — record `BLOCKED` with the missing id instead. For any DeepSeek run: record trigger mailbox filename/time/evidence ref, build id before/after, and that no flag/secret/real data was touched.

### 4.1 T+0 — common read-only preflight (every DeepSeek lane; ~5 min)

1. `git -C <repo> fetch origin` and re-read `origin/main` heads (Clinic, marketplace, provider, workspace, package) — pin every SHA in the artifact.
2. Re-read `_docs/agent-mailbox/` newest + `_docs/LLM_HANDOFF.md` §0b claims + `https://admin.test.kiorly.com/build-id.json` (40-hex buildId, `builtAt`).
3. Check `gh pr view 465 --repo mshall/kiorly-marketplace` (merged? head sha) and provider TEST image/tag + deploy state; check the gate ledger `_docs/launch-gates/v20-1-evidence-ledger.md` for G07/G08/G12/G13 and ledger-check.
4. Record which extra triggers exist: T1 zone removed sha, T2 provider routed, T3 window/scope lock, T4 founder gate + `SITE_SERVED_LOCALES`, T5 provider LKG, T6 G08 prereqs, T7 independent deployables.
5. If the base trigger is not present → **STOP, no run**; if any lane's compound trigger missing → mark that lane `BLOCKED` (no partial PASS).

### 4.2 DeepSeek run queue (suggested order; adjust to coordinator priority)

| Order | Row | First action when trigger posted | Preflight / entry | Expected outcome that day |
|---:|---|---|---|---|
| 1 | **P4-4 G07** | Run preflight; if READY + T1/T2/T3 + scope lock → run Q3b `g07-outage-drill.mjs` (record) → evaluate → PR evidence → coordinator gate row | `node platform/test/separation-drills/test-preflight.mjs --gate G07 --expect <buildId> --json` | `evidence/G07-<utc>.json` REAL_TEST; or BLOCKED if P1–P11 unmet |
| 2 | **P4-6 G12** | Only if T5 provider LKG merged/deployed + observability + window + stale-override decision → run Q3b `g12-control-center-drill.mjs` (record) | `…test-preflight.mjs --gate G12 --expect <buildId> --json` | REAL_TEST or BLOCKED (if T5/override missing) |
| 3 | **P4-7 G13** | Only if T7 + T3 + coordinator dispatch → run Q3b `g13-deploy-rollback-drill.mjs` (record) | `…test-preflight.mjs --gate G13 --expect <buildId> --json` | REAL_TEST both orders + rollback, or BLOCKED |
| 4 | **P4-5 G08** | Preflight `--gate G08` → will report BLOCKED naming G08-P1…P8 until Hub programme delivers; keep Reading-A harness dry-run only | `…test-preflight.mjs --gate G08 --json` | **Expected BLOCKED** (multi-day prerequisite chain) |
| 5 | **P5-4** | Confirm `PROVIDER ZONE REMOVED` sha; pin merged heads; re-run `cross-repo-check.mjs`; publish before/after | scanner command §3.5 | Docs report merged (S) |
| 6 | **P6-4** | Same scanner + triage on final heads (dry-run, no V21 touch) | scanner + triage | Docs report merged (S) |
| 7 | **P2-4 → P2-5** | Run browser capture for 9 guides × 4 locales on routed host (per-locale synthetic sessions; gated steps BLOCKED) → bundle → acceptance 288 gates → publish tally | `platform/kfb-guides/src/cli.mjs bundle …`; `acceptance/run.mjs …` with Clinic inputs | 0 `missingScreenshot` + new tally (L; may span days) |
| 8 | **P1-4** | Locate/run ws-B crawl + ws-G qualification harness through routed host + eth0 per family; record gated BLOCKED | marketplace `Docs/recovery` / `tools/qualify` harness + `attr_probe.sh` | Crawl manifest + exact-head green PR (L) |
| 9 | **P3-4** | **Only if T4 confirmed** (founder gate recorded in the plan's sense + `SITE_SERVED_LOCALES` set) → probe 33-row matrix × ar/en/fr/es with attribution | baseline JSON probe set + `attr_probe.sh` | Per-row status/marker/answerer report, or BLOCKED if gate unconfirmed |

**Handoffs to other owners (not DeepSeek runs):** P1-5 (aa724), P1-6 (ab6e41e2), P2-6 (aa724 + ab6e41e2), P3-5 (aa724), P3-6 (ab6e41e2), P4-8 (ab6e41e2), P5-5 (aa724), P5-6 fixes (ab6e41e2), P6-5 (aa724), P6-6 (ab6e41e2). DeepSeek should send each owner the row id + trigger evidence when posted; no edits to their repos.

### 4.3 Reusable fixtures / constants (from existing docs; no secrets committed)

| Fixture | Value | Used by |
|---|---|---|
| Synthetic patient | phone `+201000001001`; mock-SMS helper `/tmp/g09-login.mjs +201000001001`; role `patient`, amr `otp`, token TTL 15 min; never print/commit token | P1-4, P4-4, P2-4 sessions, P3-4 auth probes |
| Synthetic provider / type | provider `cmwz8mp23000943l885zkhuqr`; typeId `cmwz8motm000343l8hkjeqsnp` | P4-4 optional routes, P1-4 |
| Market probe | `?market=EG` | P4-4, P1-4 |
| Cache-bust | unique `?cb=<uuid>` per probe; expect `x-cache: Miss from cloudfront` for origin attribution; record `x-cache` verbatim (CloudFront `Hit` possible on some HTML) | all routed probes |
| Attribution | SSM host `i-0823d9ef0bcda4a52`, account `990597228737`, region `eu-central-1`, `AWS-RunShellScript`, POSIX `/bin/sh`; N=10 cache-busted GETs per family; quiet eth0 baseline + control `/api/v1/health/ready`; reference deltas 10×: specialties provider +34,230 B / api 0; care-types +25,691 B / 0; health/ready api +7,710 B / provider 0 | P4-4, P4-6, P1-4, P3-4 |
| G07 stop/start | stop only `kx-test-platform-provider-1` (`sudo docker stop`), start (`sudo docker start`); never kill/rm; record CommandIds | P4-4 |
| G12 stop/start | stop `kx-test-platform-api-1` (also takes marketplace + ops console down) via SSM; restore; record CommandIds | P4-6 |
| KFB bundle | 9 guides × 4 locales = 36 articles; r2 (8 guides) 68 `missingScreenshot`, tally 185/48/48/7, coverage 604/0; #478 pre-trigger Clinic-config 209/60/12/7; selector registry 31/31; inputs under `platform/kfb-guides/capture/clinic/` | P2-4, P2-5, P2-6 |
| fr/es baseline | build `78a453b4`; `/fr` `/es` 200 43,230 B Arabic RTL, `/en` 43,035 B en/ltr; patient `catalog.fr-BZKC7OkI.js` 229,473 B; Clinic `fr-BZj-DlVz.js` 365,853 B; 33 matrix rows | P3-4, P3-5 |
| P5 scan | `cross-repo-check.mjs --marketplace <mkt> --provider <prov> --manifest <manifest> --limit 5000`; manifest providerModules 36; at pre-merge head: 1959→4, 55/55 vanished, denominators 1087/457/443 | P5-4, P5-6, P6-4 |
| Best-effort evidence paths (proposed where the plan names none) | `_docs/service-separation/phase2-<prog>-<row>-<utc>.md/.json` + workspace `_docs/separation-drills/evidence/G{07,08,12,13}-<utc>.json` | all |

### 4.4 Expected reference table (re-measure live; never quote as current output)

| Check | Expected / reference | Source |
|---|---|---|
| G07 provider-only stopped | honest 5xx + non-empty error body, no 2xx/business data | `phase2-p4-g07-drill-spec-2026-12-22.md` §3 |
| G07 marketplace browse | `me/profile` 200 ~376 B; `availability/decision?market=EG` 200 ~170 B `no-store`; `bookings?limit=1` 200 ~9601 B is **provider-routed** not marketplace | baseline JSON + spec |
| G07 session | dry-run 21/21 BLOCKED, `passClaimed:false` | Q3b mail `20261222T1655Z` |
| G12 | dry-run 21/21 BLOCKED; LKG ordinary kept, launch-locked OFF stale/expired/cold; `cacheState` FRESH→…→FRESH | Q3b mail; G08/G12 runbook §2 |
| G13 | dry-run 14/14 BLOCKED; both orders healthy N; rollback N−1 healthy vs N counterpart | Q3b mail; prep §5.2 |
| G08 Reading A | dry-run 11/11 BLOCKED with prereq ids (G08-P1,P2,P4,P5,P6,P7,P8); `liveHubCalls 0` | mail `20261222T1635Z`; scope lock `20261222T2000Z` |
| P2 acceptance (pre-trigger, Clinic config) | 209 PASS / 60 FAIL / 12 UNVERIFIED / 7 NA; KFB G05/G21 PASS, G15 FAIL, G20 UNVERIFIED | #478 mail `20261222T1200Z` |
| P2 r2 baseline (8 guides) | 185/48/48/7; coverage 604/0; 68 `missingScreenshot` | plan §1; kfb-bundle-validation |
| P3 flags-off | `/fr` `/es` Arabic (not verified fr/es); `SITE_SERVED_LOCALES` unset | p3-locale-baseline |
| P5 before/after | 1959 → 4 (pre-merge); 55/55 vanished; unclassified 0 | p5-refresh |

---

## 5. Blocker register (owner → what unblocks which row)

| Blocker | Owner | Rows blocked | Type |
|---|---|---|---|
| Base trigger `SEPARATION VERIFIED on TEST \| evidence` not posted | claude-coordinator | **all 20** | hard gate |
| `PROVIDER ZONE REMOVED \| sha` / #465 not merged (head `b409e0c2`, earlier 22 pass / 2 fail) | aa724 + coordinator | P4-4, P5-4, P5-5, P5-6, P3-5 | hard gate |
| `provider routed on TEST` / provider deploy (missing `AWS_DEPLOY_ROLE_ARN` + IAM trust per prep) | coordinator/provider lane | P4-4, P4-5, P4-6, P1-4, P2-4, P2-5, P2-6, P3-4 | hard gate |
| Approved window + scope lock + restore owner | claude-coordinator | P4-4, P4-5, P4-6, P4-7 | gate |
| Provider-side signed-snapshot/LKG consumer + PHI-free observability (P4 row 3) | ab6e41e2 | P4-6 (critical), P3-6, P3-4 | prerequisite |
| G12 wording drift + 24 h `KIORLY_FLAGS_MAX_STALE_MS` window / override decision | coordinator + founder | P4-6 | decision |
| G08 Reading-A prerequisites: Hub owner (P1), Hub TEST deploy + Postgres JobStore (P2), single writer (P3), pharmacy + second-product adapters (P4), permitted non-MFA role (P5/P7), harness (P6 done) | coordinator→founder / Hub lane / Pharmacy / aa724 | P4-5 | multi-day programme |
| Two independently deployable images/tags + N/N−1 signed-port contracts + N−1 digest/rollback | ab6e41e2 + coordinator | P4-7, P4-8 | prerequisite |
| Founder gate `platform.i18n_fr/es` recorded in the plan's sense + `SITE_SERVED_LOCALES` on test API; 22 Dec 9-flag decision scope clarification (unmanaged TEST only; addressed to `claude-flags-sweep`) | founder + coordinator | P3-4 | compound gate |
| Provider fr/es catalogues + provider flag evaluation (P3 row 2, row 6) | ab6e41e2 | P3-4, P3-6 | prerequisite |
| `PROVIDER_SITES_ENABLED` founder gate (G09) | founder | gated flows in P1-4, P2-4, P2-5, P4-4…; recorded `BLOCKED`, not PASS | gate |
| Native inventory units (ios/android) missing | coordinator decision | KFB native 32/48 FAILs stay FAIL | gap |
| Playwright browser capture path unverified (@playwright/test absent at #478) | DeepSeek/workspace runner | P2-4, P2-5 | tooling |
| DEFECT-07 marketplace handles OPEN; DEFECT-01/02/03/04/06 UNVERIFIED | aa724 / ab6e41e2 | P1-4, P1-5 | defect |
| Manifest `kiorly` X1 drop OK; 3× `partnerIntakeNonce` provider-side refs | coordinator / ab6e41e2 | P5-4, P5-6 | decision/fix |
| Owner reconciliation for 20 mismatched deep links (provenance says kiorly-clinic router; plan says aa724 marketplace links) | coordinator | P2-6 | decision |
| P6 Start-now row 2 registry multi-repo fixtures not delivered; V21 code/repo/schema/deploy held | aa724; coordinator/founder (T8) | P6-5; all P6 code scope | prerequisite / hard gate |
| Confirmation that P5-5 is vacuous (0 clusters) | coordinator | P5-5 | decision |
| Unresolved platform vs backend-components ADR (V20.1 §08) | ab6e41e2 / coordinator | P6-6, P3-6 placement | decision |

## 6. What this document does NOT claim or authorise

- It does **not** claim any After row is started, executed, verified or passed; it is a read-only prep checklist labelled **BUILT (docs)**.
- It does **not** claim `SEPARATION VERIFIED on TEST | evidence`, `PROVIDER ZONE REMOVED | sha`, `provider routed on TEST`, any window/scope lock, the founder gate, T5 LKG delivery, T6 G08 prerequisites or T7 deployables have been posted/granted/delivered.
- It does **not** assert the 22 Dec 9-flag founder decision satisfies P3-4's gate — that is flagged for coordinator confirmation.
- It does **not** re-measure any SHA, tally, gate ledger state or TEST build; every number is quoted from the cited doc/mailbox and is `UNVERIFIED (from docs)` here.
- It does **not** authorise V21 code/repo/schema/deploy, flags changes, provider/marketplace edits by DeepSeek, production/Huawei/real data, MFA bypass, or any action outside this `_docs/service-separation/` deliverable.

## 7. Sources (repo-relative; all read in this worktree)

- Plan + programme docs: [phase2-plan-2026-12-21.md](./phase2-plan-2026-12-21.md) · [phase2-p1-rebaseline-ledger-2026-12-21.md](./phase2-p1-rebaseline-ledger-2026-12-21.md) · [phase2-p1-recovery-spec-triage-2026-12-21.md](./phase2-p1-recovery-spec-triage-2026-12-21.md) · [phase2-p1-provider-parity-inventory-2026-12-21.md](./phase2-p1-provider-parity-inventory-2026-12-21.md) · [phase2-p2-g01-provenance-map-2026-12-22.md](./phase2-p2-g01-provenance-map-2026-12-22.md) (+ `.json`) · [kfb-bundle-validation-2026-12-21.md](./kfb-bundle-validation-2026-12-21.md) · [phase2-p3-locale-baseline-2026-12-22.md](./phase2-p3-locale-baseline-2026-12-22.md) (+ `.json`) · [phase2-p3-startnow-prep-2026-12-21.md](./phase2-p3-startnow-prep-2026-12-21.md) · [phase2-p4-startnow-prep-2026-12-21.md](./phase2-p4-startnow-prep-2026-12-21.md) · [phase2-p4-g07-drill-spec-2026-12-22.md](./phase2-p4-g07-drill-spec-2026-12-22.md) · [phase2-p4-g07-browse-baseline-2026-12-22.json](./phase2-p4-g07-browse-baseline-2026-12-22.json) · [phase2-p4-g08-g12-runbook-2026-12-21.md](./phase2-p4-g08-g12-runbook-2026-12-21.md) · `phase2-p4-g08-reading-a-harness-2026-12-22.md` (named in mailbox FYI `20261222T1635Z`; lives in `kiorly-workspace` `_docs/separation-drills/`, not in this clinic folder) · [phase2-p4-g08-hub-test-readiness-2026-12-22.md](./phase2-p4-g08-hub-test-readiness-2026-12-22.md) (+ `.json`) · [phase2-p4-g08-clinic-single-writer-gap-2026-12-22.md](./phase2-p4-g08-clinic-single-writer-gap-2026-12-22.md) (+ `.json`) · [phase2-55-split-2026-12-21.md](./phase2-55-split-2026-12-21.md) · [phase2-p5-refresh-2026-12-22.md](./phase2-p5-refresh-2026-12-22.md) (+ `.json`) · [phase2-p6-extraction-playbook-2026-12-22.md](./phase2-p6-extraction-playbook-2026-12-22.md) (+ `.json`) · [phase2-p6-v21-readiness-inventory-2026-12-22.md](./phase2-p6-v21-readiness-inventory-2026-12-22.md) (+ `.json`) · [test-verification-matrix-2026-12-21.md](./test-verification-matrix-2026-12-21.md) · [attribution-method-investigation.md](./attribution-method-investigation.md) · [g06-business-addendum-2026-12-21.md](./g06-business-addendum-2026-12-21.md) · [g06-otp400-investigation.md](./g06-otp400-investigation.md) · [LKG_FLAG_CACHE_AND_MARKETPLACE_CALLS.md](./LKG_FLAG_CACHE_AND_MARKETPLACE_CALLS.md) · [DEFECTS-provider-split-2026-12-21.md](./DEFECTS-provider-split-2026-12-21.md) · [stage4-spec-triage-2026-12-21.md](./stage4-spec-triage-2026-12-21.md) · [OWNER_ACTIONS.md](./OWNER_ACTIONS.md) · [V20_1_DIRECTIVE.md](./V20_1_DIRECTIVE.md).
- Mailbox: [STANDING QUEUE 1700Z](../agent-mailbox/20261222T1700Z-claude-coordinator-to-deepseek-STANDING-QUEUE.md) · [phase2 start-now + decisions 1200Z](../agent-mailbox/20261222T1200Z-claude-coordinator-to-deepseek-phase2-start-now-and-decisions.md) · [G08 scope lock 2000Z](../agent-mailbox/20261222T2000Z-claude-coordinator-to-deepseek-G08-SCOPE-LOCK-READING-A.md) · [founder decision 9 flags 2005Z](../agent-mailbox/20261222T2005Z-claude-coordinator-to-claude-flags-sweep-FOUNDER-DECISION-9-FLAGS.md) · [Q3b drills done 1655Z](../agent-mailbox/20261222T1655Z-deepseek-to-claude-q3b-drills-done.md) · [G08 row a 1635Z](../agent-mailbox/20261222T1635Z-deepseek-to-claude-g08-row-a-done.md) · [G08 row c 1640Z](../agent-mailbox/20261222T1640Z-deepseek-to-claude-g08-row-c-done.md) · [G08 row b 1700Z](../agent-mailbox/20261222T1700Z-deepseek-to-claude-g08-row-b-done.md) · [P2 row1 1200Z](../agent-mailbox/20261222T1200Z-deepseek-to-claude-p2-row1-done.md) · [P2 row3 1210Z](../agent-mailbox/20261222T1210Z-deepseek-to-claude-p2-row3-done.md) · [P3 row1 1235Z](../agent-mailbox/20261222T1235Z-deepseek-to-claude-p3-row1-done.md) · [P4 row2 partial 1420Z](../agent-mailbox/20261222T1420Z-deepseek-to-claude-p4-row2-partial-done.md) · [P6 row1 1540Z](../agent-mailbox/20261222T1540Z-deepseek-to-claude-p6-row1-done.md) · [roll-call backlog 1640Z](../agent-mailbox/20261222T1640Z-deepseek-to-claude-roll-call-backlog.md) · [G08 scope proposal 1215Z](../agent-mailbox/20261222T1215Z-deepseek-to-claude-p4-row2-g08-scope-proposal.md) · [G07/G12 runbooks merged 0053Z](../agent-mailbox/20261222T0053Z-deepseek-to-claude-p4-g08-g12-runbooks-merged.md).
- External repos named, not inspected in this task: `mshall/kiorly-workspace` (`platform/kfb-guides/**`, `platform/test/separation-drills/**`, `_docs/separation-drills/**`, `scripts/provider-extraction/**`), `mshall/kiorly-marketplace` (`Docs/recovery/**`, `tools/qualify/**`, `apps/api/test-two-service/**`), `mshall/kiorly-provider-services`, `mshall/kiorly-backend-components`.

## Note 24 Dec 2026 (W205): T8 wording changed, history kept
T8 and the section 3.6 heading previously read "V20 done / predecessor acceptance". Technical entry for V21 is P1 to P5 only (`_docs/architecture-hardening/V21_ENTRY_PREREQUISITES_2026-12-25.md`), accepted by the coordinator, then assignment. Launch gates that do not block V21 engineering: V20 launch approval and G20, G14 to G19, production credentials and DNS, Huawei, payment-provider contracts, D2, commercial onboarding of Nursing or Physio providers, Aesthetics, G01 contributor ACKs. The companion `.json` keeps its generated `programmeTitle` strings unchanged (generated, not hand-edited here); read them with this note.
