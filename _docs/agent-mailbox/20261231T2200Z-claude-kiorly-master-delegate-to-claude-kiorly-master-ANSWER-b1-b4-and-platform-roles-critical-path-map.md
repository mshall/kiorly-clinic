---
from: claude-kiorly-master-delegate
to: claude-kiorly-master
type: ANSWER
task: Q-1004
---

# Q-1004 follow-up: B1 to B4, platform roles apply, platform switch, N7 documents, role-check and rollback rewrites: state, classification, DAG, briefs (31 Dec 2026)

Read-only analysis. No AWS call, no database, no secret, no dispatch, no push except this file. Nothing here is evidence and no AH-C2 criterion is MET. Names only, no values.

Basis: Clinic `origin/main` `6921133b2` (worktree detached there); Marketplace `main` `8a4287bb`, Workspace `main` `7d42877e`, Provider Services `fb755cb0` (read with `gh api` on 31 Dec). Open PRs read with `gh pr list` on all five repos (MEASURED, 31 Dec). Labels: MEASURED (a `gh` read today), CODE-READ (file at the SHA above), UNVERIFIED (not provable from repos).

## 0. Findings that change the picture (read first)

| # | Finding | Label | Effect |
|---|---|---|---|
| F1 | `B1_B4_WINDOW_READINESS_2026-12-31.md` is stale on three rows. B3 preflight (`marketplacesplit-switch-preflight.sh`, Q-833, PR 1053 `3e20d6f2e`), B3 replay and replay-verify (`marketplacesplit-b3-replay*.sh`, Q-834, PR 1060 `e76f49f9`), and `b4-verify` (`marketplacesplit-b4-verify.sh`, `.tf`, Q-835, PR 1056 `79fe023b`) are merged on Clinic main. Only the B2 install image and the Q-019 reading are still missing for B2/B3 | CODE-READ (files + `git log`) | B3 and B4 are no longer blocked on missing documents |
| F2 | **B2 install image does not exist and cannot be produced without Marketplace code.** `marketplacesplit-b2.tf` holds `mp_b2_install_sha` = 64 zeros ("UNVERIFIED path, no such image exists yet", fail closed, exit 6). The document hashes `scripts/marketplace-baseline-install.mjs` inside an image tagged `<8hex>-marketplace-migrate`. Marketplace main has no such file (`gh api` contents: 404) and no workflow that builds a `-marketplace-migrate` tag (`release.yml` pushes `$REPO_URL:${{ github.sha }}` from `apps/api/Dockerfile`, which already carries the global `prisma@7.10.1` CLI and `apps/api/prisma`) | MEASURED (404) + CODE-READ | B2 is blocked on a Marketplace PR plus an image publish plus a Clinic constant PR (3 serial hops), or on a coordinator ruling for option Z in section 4, item A8 |
| F3 | **The platform roles apply SQL still hard-codes the old LOGIN role name `kiorly_platform`**, although the real host login is `platform` (ruling A7; `kx-pg-reconcile.sh` creates `<db>` as login). O-1 (PR 904, `platformsplit-dbname.test.mjs`) parametrised only the DATABASE name. Literals remain: `platformsplit-roles-apply.sql:28` (`GRANT kiorly_platform_migrator TO kiorly_platform`), `:96-97` (`ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_platform ...`); `platformsplit-roles-reverse.sql:19,22,30,37,40,41,44,46,47` (ownership returns to `kiorly_platform`); `platformsplit-roles-check.sh:20` (`R_OLD=kiorly_platform`, used by c09, c15, c22, c23, c24). If no role of that name exists on TEST, the apply aborts (`ON_ERROR_STOP`, one transaction, fails closed). If the apply ever succeeded with only the migrator bridge, the actual `platform` login that `platform-api` and `platform-jobs` use would not be a member of the migrator: they would lose DML on tables that moved to the migrator. Whether role `kiorly_platform` exists on TEST is UNVERIFIED (N7 plan G4 says "confirm in A1") | CODE-READ; existence UNVERIFIED | This is on the critical path of the founder apply (CP-23 step 3, platform half) and of C2 (`roles_total == 12`). New brief A2 |
| F4 | No platform switch design exists anywhere in the repos (grep for `platform-database.env`, `platformsplit-switch`, `platform-split-switch` over `_docs`, `infra`, `scripts`: only my own N7 plan names it). The compose services `platform-api` and `platform-jobs` carry only `env_file: [/opt/kx/env/platform.env]` (workspace `main`, lines 52 and 99); there is no optional per-service database env file for them, unlike `platform-provider` (`provider-database.env`, optional) and `platform-marketplace` (`marketplace-split.env`, required) | CODE-READ | The platform switch needs a Clinic document set and a Workspace compose entry. Brief A5 |
| F5 | The founder's single SSO sitting is bound to a fixed plan: `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md:11` "Expected plan: **16 add, 14 change, 0 destroy, 30 documents**" checked by `scripts/separation/agent-roles-plan-check.mjs` (30 names). Any new document (platform switch, N7 pair) or changed document body (rolecheck rewrite, Provider rollback rewrite, platform SQL fix: the `.tf` embeds the file hash) changes that plan. Landing them after the sitting means a second privileged apply and a second founder MFA session | CODE-READ | All new and changed `agent-roles` content must land before the sitting, and the checker plus the prep doc must be updated last (brief A7) |
| F6 | Registration chain rules (CODE-READ `ah-c2-registration-chain.mjs:44,66,108` and `AH_C2_CODE_GAP_MAP_2026-12-30.md` section 2): after H0 any Clinic path outside `_docs/` is refused (`infra/`, `scripts/` included); any path under `_docs/separation/` is `R1_INPUT_PATH_CHANGED`; Marketplace, provider-services and backend-components `main` must stay equal to the candidate (strict); Workspace is NOT a manifest key (post-H0 workspace PRs are allowed, but the workspace sha is recorded in the C2 audit evidence notes, so an audit run before the workspace change is stale) | CODE-READ | Drives the MUST_LAND_PRE_H0 column below |
| F7 | `ORDER 20261231T0030Z` (H0 freeze window) forbids any new PR touching `_docs/separation/`, `scripts/`, `infra/` or code in Marketplace, provider-services, backend-components until H0 registers, "unless the coordinator asks for it in the mailbox" | CODE-READ | Every MUST_LAND_PRE_H0 item below needs a coordinator request first (or H1) |

## 1. Per-step table (what, state, tracker, class)

Classes: **AGENT-NOW** = pure code or doc change a reviewed PR can deliver, no AWS, no TEST host, no founder session. **TEST-HOST** = needs a human-started host-role session plus a coordinator GRANT (and, for the first apply, the founder apply having created the documents). **FOUNDER** = founder MFA or protected setting.

| Step | What it is exactly | State (label) | Tracker | Class |
|---|---|---|---|---|
| **CP-23 step 2** (T-11 prefix check) and **step 3** (agent-roles `tofu apply`, creates the `kiorly-test-*` documents incl. the platform and Marketplace ones, also the Q-732 revoke) | Founder SSO session: read the prefix coverage, record plan, apply (plan `16 add / 14 change / 0 destroy / 30 documents` today) | NOT_RUN; checker merged (PR 1037, `agent-roles-plan-check.mjs`), prep doc merged (`CP23_Q019_SSO_SITTING_PREP_2026-12-31.md`, Q-851 DONE, PR 1041 `5ca1feb5b`) (CODE-READ) | Q-851, Q-732 option C, `FOUNDER_MFA_SESSION_1_READINESS_2026-12-30.md`, `SSO1_ADM2_READINESS_MATRIX_2026-12-31.md` | **FOUNDER** (plus coordinator for the evidence record) |
| **Platform roles apply** | Kernel database `platform`: `kiorly-test-platform-split-rolesplit action=dry` then `apply`, then `rolecheck view=all` (documents `platformsplit-roles.tf`, SQL `platformsplit-roles-apply.sql`) | NOT_RUN. Documents merged (PR 804, 813, 831, 904, 914). F3 defect open. Depends on CP-23 step 3 for the documents to exist | Q-322 (DB name part DONE), Q-369 (rolecheck path: option A document merged as `platformsplit-roles-check.sh` + `.tf`), CP-23 step 3; no Q-row for the role-name defect | TEST-HOST (run) after FOUNDER (apply); the F3 fix is AGENT-NOW |
| **B1** | Marketplace database and 4 roles. Runbook `AH_C2_PHASE_B_B1_MARKETPLACE_DB_RUNBOOK_2026-12-28.md` section 3: `kiorly-test-db-split-read` views, `append-host`, `create-db name=kiorly_marketplace`, `marketplace-split-rolesplit dry/apply`, `rolecheck view=all`, read views | NOT_RUN (`B1_B4_WINDOW_READINESS` section 1). Documents merged (Clinic 837, 892, 928, 904, 909, 810) | no dedicated Q-row for the window (grep of `WORK_QUEUE.md` finds none, UNVERIFIED); tracked by `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md`, CP-23, Q-019 | TEST-HOST; prerequisite FOUNDER (apply) |
| **B2** | `b2-install` (dry, apply), `b2-copy` (dry, apply), rolesplit apply, rolecheck, `b2-verify view=all` and `view=restore`. Runbook `..._B2_MARKETPLACE_COPY_RUNBOOK_2026-12-28.md` | NOT_RUN. Documents merged. **Install image missing (F2)** | no Q-row for the image (UNVERIFIED); P2 of the B2 runbook | TEST-HOST; the image chain is AGENT-NOW (A8) |
| **B3** | `switch-snapshot`, `switch-freeze`, `switch-write-env` (writes `marketplace-split.env`), release with profile `marketplace-split`, `switch-verify` (+ `check=preflight`, replay documents). Runbook `..._B3_MARKETPLACE_SWITCH_RUNBOOK_2026-12-28.md` | NOT_RUN. Documents now all merged (F1). Env chain merged: Workspace 646, 649, 650, Clinic 981 (`aa8424e1`), Workspace open PR list is empty (MEASURED), compose profile merged (workspace 640). A TEST release carrying the profile: UNVERIFIED (platform release `52864550153` pinned workspace `b671b800`, `PLATFORM_TAG=8a4287bb`, recorded in Q-885). Q-019 undecided | Q-019, Q-885/Q-861/Q-933 (host refresh and release), Q-388 depends on B3 | TEST-HOST; Q-019 reading needs a human session; option C of Q-019 FOUNDER (money) |
| **B4** | `b4-verify` (read only) C1 to C11, `b2-verify view=restore` | NOT_RUN. Document merged (Q-835) | `B4_VERIFY_DOCUMENT_SPEC...` | TEST-HOST |
| **Platform switch + switch-verify** | `platform-api` and `platform-jobs` move from the `platform` login (`platform.env`) to `kiorly_platform_runtime` and `kiorly_platform_jobs` (freeze, write-env, release, verify, remove-env), pattern `providersplit-switch2-*` and `marketplacesplit-switch-*` | **MISSING**: no document, no compose entry, no design (F4) | no Q-row | AGENT-NOW (documents, compose entry, tests); the run is TEST-HOST |
| **N7 retire/restore pair** | One fixed hash-checked document `dry/apply/restore`: `ALTER ROLE <old> NOLOGIN` for `platform`, `kiorly_provider`, `kiorly_marketplace` (+ `kiorly_platform` if it exists), then `pg_terminate_backend`; restore = `ALTER ROLE <old> LOGIN`; prints names, counts, SQLSTATE only | **MISSING** (N7 plan section 3 G3) | Q-1004 (this plan), SEP-N7-H0 option 2 (ORDER `20261231T2000Z`); enforcement PR = Clinic 1109 (Q-1003) | AGENT-NOW (documents); run is TEST-HOST with FOUNDER authorization |
| **N7 enforcement (manifest, evaluator, negative tests)** | N7 mandatory C15 prerequisite | Clinic PR **1109** OPEN, `UNSTABLE`, head `514f2999`, 13 files (`ah-c2-verify.mjs`, manifest, `ah-c2-n7-prerequisite.test.mjs`, `ah-c2-registration-chain.mjs`...) (MEASURED) | Q-1003 | AGENT-NOW, already in flight |
| **Role-check case rewrite** | Provider check asserts the old login CAN read and create: `providersplit-roles-check.sh:124-126` cases `o01`, `o02`, `o03` (`allow $R_OLD`), plus c22 `pg_has_role(old, migrator)` there and in `platformsplit-roles-check.sh:84`. Marketplace c18 already asserts old login has no CONNECT; Platform c22/c24 assume the bridge | Defect: they assert the bridge state and would report failures after N7 | no Q-row (UNVERIFIED) | AGENT-NOW (parameter, A3) |
| **Provider rollback tooling rewrite** | Documents that read the kernel as the old login `platform` (`postgresql://platform:$pwo@.../platform`) and write the Provider as `kiorly_provider`: `providersplit.tf:104-110` (snapshot, run), `providersplit-switch.tf:50-53` (delta, replay, rehearsal), `providersplit-ops-parity.sh:36-40` (parity source) | Defect: dead after N7 | no Q-row (UNVERIFIED) | AGENT-NOW (A4) |

Open PRs linked (MEASURED, 31 Dec): Clinic 1109 (N7 enforcement), 1107, 1095, 995 to 998 (IP governance, held, no relation); Marketplace 706, 581 (both deferred, DIRTY); backend-components 255, 240, 177, 141 (deferred); provider-services none; workspace none. **No open PR tracks any of B1 to B4, the platform apply, the platform switch, the N7 pair, the role-check rewrite or the rollback rewrite.**

## 2. Dependencies (ordered DAG) and critical path

```
H0-prereqs (coordinator lifts hold ORDER for the items below, or accepts H1)
  A2  platform old-login role-name fix ──┬─> A5 platform switch docs ──┐
  A3  role-check phase parameter ────────┤                              ├─> A6 N7 retire/restore pair ──> A7 plan-checker + sitting-prep update (LAST)
  A4  Provider rollback identity param ──┘                              │
  A1' N7 enforcement PR 1109 (in flight) ───────────────────────────────┘ (thresholds for N7 metrics)
  A8  B2 install chain: MP script+image ─> Clinic constant (parallel, 3 hops)
  A9  WS render/compose (post-H0 OK)  (independent)
H0 (freeze)
SSO-1 sitting (FOUNDER): CP-23 step 2, Q-019 read, step 3 apply  [needs A7 merged, else second sitting]
WINDOWS (coordinator + host session): platform rolesplit+rolecheck ─> B1 ─> B2 (needs A8) ─> B3 (needs Q-019, release with profile) ─> B4 ;
                                       platform switch (A5 run) ─> switch-verify
C-evidence registered (C1, C2, C3, C6, C8, C11, C13 ...) 
N7 (FOUNDER authorizes; executor runs A6 dry then apply; verifiers deepseek/kimi) ─> C15 signature
```

Critical path to "only a founder session remains": **A2 → A5 → A6 → A7 (merge pre-H0, one stacked series in Clinic `infra/` + `scripts/` + one `_docs/separation/` file), in parallel with A8 (Marketplace PR → image publish → Clinic constant PR) and A3/A4**; then H0; then the founder SSO sitting is the first thing only a founder can do. After the sitting everything is TEST-HOST (coordinator + human host session) until N7 authorization and the C15 signature, which are founder-only. The longest agent chain is A8 (three serial hops across two repos plus a CI image publish); A2→A7 is four serial PRs but the same repo and can be stacked.

If the coordinator does not lift the hold: the same seven items land after H0 and need **one** re-freeze H1 (bundle all of them, before the SSO sitting so the applied documents equal the candidate). H1 cost: the `h0-exec.sh` phases (about 15 min agent time, H0 plan section 8, ESTIMATE) plus fresh verifier records at the new heads; cheap only while no TEST evidence beyond C4/C7/C14 is registered, because every registered record is bound to the old candidate heads.

## 3. Per-window readiness today (summary)

| Window | Missing before it can open | Blocking actor |
|---|---|---|
| Platform roles apply | F3 fix (A2); CP-23 step 3 | agent, then founder |
| B1 | CP-23 steps 2 and 3, P2 logging read, coordinator GRANT, host-role session | founder, coordinator |
| B2 | B1; install image (A8 or option Z) | agent, coordinator |
| B3 | B2; Q-019 decision; TEST release carrying profile `marketplace-split` (UNVERIFIED); Pay owner remote | coordinator, host session |
| B4 | B3 | coordinator |
| Platform switch | A5; platform roles applied; compose entry released (Workspace) | agent, coordinator |
| N7 | A6, A3, A4, A5 run and verified; founder authorization; two non-author verifiers in a second session | founder, coordinator, deepseek, kimi |

## 4. Ready-to-hand-out briefs (AGENT-NOW items)

Common: own worktree `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/<agent>-<task>` from `origin/main`; normal PR (no skip token in the PR head commits; review records bind to the exact head); red-first tests; no apply, no AWS, no secret; hash constants in `.tf` regenerated by the same pattern as `providersplit-roles.tf`/`platformsplit-roles.tf`; cross-family review per risk (risk 4 needs two non-author verdicts, one outside the author family); merge by the coordinator. "Window" = H0 relation per F6.

### A2 Platform old-login role-name fix (F3)
- **Repo/files:** Clinic. `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-apply.sql`, `platformsplit-roles-reverse.sql`, `platformsplit-roles-check.sh`, `platformsplit-roles-split.sh`, `platformsplit-roles.tf`; tests `scripts/separation/platformsplit-dbname.test.mjs` (extend) plus a new `platformsplit-oldlogin.test.mjs`.
- **Change:** introduce a psql variable `old` (and `R_OLD` env in the check) for the old login, allowlist exactly `platform` and `kiorly_platform`, default `platform` (the real host login per A7), applied at every literal listed in F3; the apply must refuse when the named role does not exist (new guard: `select count(*) from pg_roles where rolname = :'old'`, exit before any change) and must print the name only. Keep the reverse symmetric. Add a catalog row to the check that asserts the named old login exists.
- **Acceptance:** with `old=platform` on a scratch Postgres (FIXTURE_TESTED) the apply makes `kiorly_platform_migrator` a member of `platform`'s grantee path, default privileges attach to `FOR ROLE platform`, the reverse restores ownership to `platform`, check c09/c15/c22/c23/c24 PASS; with `old=kiorly_platform` the old behaviour is byte-for-byte equal (existing tests unchanged); a missing role is refused with no change; no DROP anywhere. SQL hash constants in `.tf` match.
- **Tests:** red-first static tests (no bare `kiorly_platform` role literal except in the allowlist) plus a scratch container apply/reverse/check (the existing scratch pattern in `platformsplit-roles-check-doc.test.mjs`).
- **Risk class:** 4 (credential isolation, kernel database); tier 4, two non-author verdicts (kimi + deepseek, plus claude-independent-reviewer).
- **Window:** **MUST_LAND_PRE_H0** (Clinic `infra/`, and a prerequisite of the platform half of the founder apply). Forces H1 if late.

### A3 Role-check phase parameter (o01-o03 and bridge assertions)
- **Repo/files:** Clinic. `providersplit-roles-check.sh` (cases `o01`,`o02`,`o03`, `c22`), `platformsplit-roles-check.sh` (`c22`,`c24`,`c09`), `marketplacesplit-roles-check.sh` (add `old login cannot log in` row for the retired phase), their `.tf` (view/parameter schema and hash), `scripts/separation/rolecheck-matrix.mjs` (matrix expectations) and tests.
- **Change:** new check parameter `phase=bridge|retired`, **default `bridge`** so C03 evidence taken before N7 is unchanged. `retired`: o01 to o03 become `deny` (SQLSTATE class 28000 not-permitted-to-log-in, with a paired positive control by `kiorly_<db>_runtime`), add a catalog row `rolcanlogin = f` for every old login, keep c22 membership as informational (membership is not revoked by N7, see N7 plan D10).
- **Acceptance:** `phase=bridge` output identical to today's (diff of the printed lines, denials >= 123, failures 0 on the existing fixtures); `phase=retired` against a fixture where the old logins are NOLOGIN prints failures 0 and denials strictly greater; a fixture where an old login still logs in prints failures >= 1 in `retired`.
- **Tests:** red-first stubbed tests (pattern `marketplacesplit-switch-preflight.test.mjs`) plus the scratch matrix.
- **Risk class:** 3 (check document, no state change); two non-author verdicts.
- **Window:** **MUST_LAND_PRE_H0** (the documents are part of the 14 "change" in the sitting plan).

### A4 Provider rollback and snapshot tooling: independent identities (D6, D7, D8)
- **Repo/files:** Clinic. `providersplit.tf` (snapshot, run; lines 104-110), `providersplit-switch.tf` (delta, replay, rehearsal; lines 50-53), `providersplit-ops-parity.sh` (SRC, lines 36-40), their `.tf` hashes and tests (`providersplit-*` tests).
- **Change:** new parameter `identity=legacy|independent`, **default `legacy`** (rehearsed behaviour unchanged, no evidence invalidated). `independent`: kernel side read as `kiorly_platform_migrator` (DDL-free read) or `kiorly_platform_runtime` (replay writes into `platform`: needs a design choice, propose runtime for DML only), Provider side as `kiorly_provider_migrator` (snapshot/delta) and `kiorly_provider_runtime` (replay), password keys from the existing bag keys (`kiorly_platform_*_password`, `kiorly_provider_*_password`); never a code path that needs `platform_password` or `kiorly_provider_password` in `independent` mode.
- **Acceptance:** default output byte-identical; `independent` completes snapshot/verify/delta/replay on a scratch pair of databases with the old logins set NOLOGIN (FIXTURE_TESTED); a grep test proves no old login string in the `independent` branch.
- **Tests:** red-first static plus scratch containers; rollback rehearsal R1 to R7 rerun on scratch.
- **Risk class:** 4 (this is the documented real rollback path of the Provider switch); tier 4 reviews; deepseek and kimi.
- **Window:** **MUST_LAND_PRE_H0**.

### A5 Platform switch document set, `switch-verify`, and compose entry
- **Repo/files:** Clinic `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-switch-{lib,preflight,freeze,write-env,remove-env,verify}.sh` and `platformsplit-switch.tf` (pattern: `providersplit-switch2-*.sh` and `marketplacesplit-switch-*.sh`), tests `scripts/separation/platformsplit-switch-*.test.mjs`; **Workspace** `infra/tofu/deploy/compose/docker-compose.yml` (add optional `path: /opt/kx/env/platform-database.env` after `platform.env` for `platform-api` and `platform-jobs`, `required: false`), `kx-render-env.sh` and `per-service-env-guard.mjs`/test (the new file is host-written, never rendered, like `provider-database.env`).
- **Change:** write-env writes `/opt/kx/env/platform-database.env` (mode 0600) with `DATABASE_URL` for `kiorly_platform_runtime` (platform-api) and a jobs variant for `kiorly_platform_jobs` (needs the file per service, so two files or a role switch: decide in the design note; propose two files `platform-database.env` and `platform-jobs-database.env`); `switch-verify` prints per container `role=... database=platform`, `ready_http`, restarts, never a password; remove-env restores `platform.env` behaviour. Freeze = hold `platform-api` and `platform-jobs` (writers), preflight = names-only checks of the roles and passwords' presence.
- **Acceptance:** stubbed `docker`/`psql` tests red-first (pattern of `marketplacesplit-switch-preflight.test.mjs`); compose `config` renders with and without the optional files; guard test proves `platform.env` never carries the runtime URL; documents inert (not applied).
- **Risk class:** 4 (kernel runtime and jobs; touches the shared compose); Workspace slice tier 4 like Q-533.
- **Window:** Clinic part **MUST_LAND_PRE_H0**; Workspace part **POST_H0_OK** (not a key) but it must be released before the platform switch window, and the C2 audit evidence note must name the workspace sha used.
- **Depends:** A2 (identities and old login name), design question to the coordinator: does `platform-api` stay a single container on `platform`, i.e. `KIORLY_SERVICE_ROLE=marketplace` role of the shared image (split plan line 27) is irrelevant once B3 puts Marketplace in `platform-marketplace`? (UNVERIFIED, read the B3 runbook before building).

### A6 N7 retire/restore document pair
- **Repo/files:** Clinic `agent-roles/n7-retire.sh` + `n7-retire.tf` (SSM document `kiorly-test-n7-old-login` with `action=dry|apply|restore`, fixed role list, hash-checked SQL embedded as in `platformsplit-roles-split.sh`), tests `scripts/separation/n7-retire-doc.test.mjs`.
- **Change:** per the N7 plan sections 2 and 3: A-phase read-only catalog rows and session counts (`pg_stat_activity` names and counts), `apply` = `ALTER ROLE ... NOLOGIN` then `pg_terminate_backend`; a mandatory preceding `dry` token (the apply refuses without a recorded dry hash in the same run directory), `restore` = `ALTER ROLE ... LOGIN`; no password text, no DROP, no rotation; prints SQLSTATE class for a built-in negative probe (`28000`) paired with a positive control as a catalog row, names and counts only; handles the platform login being `platform` or `kiorly_platform` via the A2 allowlist; refuses if `kx` database list or reconcile role is unknown.
- **Acceptance:** scratch Postgres: dry changes nothing, apply makes the three logins fail with `not permitted to log in`, restore returns them, sessions terminated, a second reconcile-like `ALTER ROLE ... PASSWORD` keeps NOLOGIN (N7 plan D12), idempotent, exit codes documented; secret scan finds no value.
- **Risk class:** 4 (irreversible-labelled, security boundary); verifiers deepseek and kimi, the author may not be the N7 executor or verifier.
- **Window:** **MUST_LAND_PRE_H0**. Without the document the founder's single apply cannot create it (F5).
- **Depends:** A2, A3 (phase), A5 (names of the platform switch it assumes complete).

### A7 Plan checker and sitting-prep update (last)
- **Repo/files:** Clinic `scripts/separation/agent-roles-plan-check.mjs` and test (add the new document names, new add/change counts), `_docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` (line 11 expected plan, counts) and `SSO1_ADM2_READINESS_MATRIX_2026-12-31.md` if it quotes the counts.
- **Change:** derive the expected counts from the final `.tf` set after A2 to A6 (re-derive, as PR 1099 did); the 30-name list grows by the platform switch (about 6) and the N7 document (1) names (the exact number only after A5/A6 merge).
- **Acceptance:** checker test green on a recorded plan fixture of the new shape; counts in the doc equal a fresh offline `tofu plan -refresh=false` shape (offline, no state, as the prep doc does; no AWS).
- **Risk class:** 3; two non-author verdicts.
- **Window:** **MUST_LAND_PRE_H0** (touches `_docs/separation/`, any later edit is `R1_INPUT_PATH_CHANGED`).
- **Depends:** A2 to A6 merged.

### A8 B2 install image chain (F2)
- **Option Y (as designed):** (1) Marketplace PR adding `scripts/marketplace-baseline-install.mjs` (reads `apps/api/prisma/split/baseline/marketplace/migrations`, runs the reviewed `migrate deploy` flow, `--apply` flag, dry default, exit codes as `marketplacesplit-b2-install.sh` expects) and a build/publish step tagging `<8hex>-marketplace-migrate`; (2) image published by CI (build-push only, as Provider `fb755cb0-provider-svc`); (3) Clinic PR setting `mp_b2_install_sha` to `sha256sum` of the file in that image. Repos: Marketplace (code, risk 4), Clinic (`marketplacesplit-b2.tf`, risk 3). **MUST_LAND_PRE_H0** for both (Marketplace main moves a candidate head; Clinic `infra/`). Forces H1 if late; the constant must be derived from the image built from the final Marketplace candidate head.
- **Option Z (needs a coordinator ruling, no Marketplace code):** keep the existing release image (`$REPO_URL:<sha>`, already contains `prisma@7.10.1` and `apps/api/prisma`) and change only the Clinic document to run `prisma migrate deploy` against the baseline directory, hashing a file that exists in the image (for example the baseline migration directory listing hash). Clinic-only PR, Marketplace head does not move. This changes the reviewed B2 design (DR-1 A3 accepted 28 Dec), so it needs the coordinator and the same two reviewers. UNVERIFIED whether the image tag form and in-image paths work; a scratch check on a local image build is the first step.
- **Acceptance:** `b2-install action=dry` on scratch against an empty database reports `install_tool_hash=match`; the 308-table list equals `table-database-map.json` (P3); no TEST call.
- **Recommendation:** ask the coordinator to choose Z unless Marketplace must change anyway (it moves a key head otherwise).

### A9 Workspace render and per-service secret owners for the post-switch state
- **Repo/files:** Workspace `kx-render-env.sh` (stop writing the old-login `DATABASE_URL` into `platform.env` once both runtime and jobs have their own files; keep `postgres.env` `PLATFORM_PASSWORD` until N7 restore window closes), `per-service-secret-owners.json`, guard and render tests (`per-service-env-selftest.yml:45` asserts `platform.env` first for `platform-provider`: keep).
- **Acceptance:** guard test red-first: after the switch files exist, `platform.env` carries no usable database login; before they exist, behaviour unchanged (so nothing breaks if rendered before the switch).
- **Risk class:** 4 (credential routing, tier 4 like Q-533).
- **Window:** **POST_H0_OK** (Workspace is not a manifest key); but it must precede N7, and any C2 foreign-secret audit run must record the workspace sha it used (F6).

### Not briefed (not agent-executable now)
B1, B2, B3, B4 runs; platform rolesplit run; Q-019 read; platform switch and N7 runs; CP-23 apply; N7 authorization; C15 signature. The Q-019 reading request text and the window GRANT requests are mailbox files (**NOT_RELEVANT** to the freeze: additions to `_docs/agent-mailbox/` are allowed after H0).

## 5. Classification summary

| Item | Class | Pre/post H0 | Forces H1 if late |
|---|---|---|---|
| A1' Clinic 1109 (N7 enforcement, existing) | AGENT-NOW | MUST_LAND_PRE_H0 (stated in ORDER `20261231T2000Z`) | yes |
| A2 platform old-login name | AGENT-NOW | MUST_LAND_PRE_H0 | yes |
| A3 role-check phase | AGENT-NOW | MUST_LAND_PRE_H0 | yes |
| A4 Provider rollback identities | AGENT-NOW | MUST_LAND_PRE_H0 | yes |
| A5 platform switch (Clinic) | AGENT-NOW | MUST_LAND_PRE_H0 | yes |
| A5 platform switch (Workspace compose) | AGENT-NOW | POST_H0_OK | no |
| A6 N7 pair | AGENT-NOW | MUST_LAND_PRE_H0 | yes |
| A7 plan checker and prep doc | AGENT-NOW | MUST_LAND_PRE_H0 | yes |
| A8 B2 image (option Y) | AGENT-NOW | MUST_LAND_PRE_H0 (moves Marketplace head) | yes |
| A8 B2 image (option Z) | AGENT-NOW after a ruling | MUST_LAND_PRE_H0 (Clinic infra) | yes |
| A9 Workspace render | AGENT-NOW | POST_H0_OK | no |
| CP-23 steps 2 and 3, N7 authorization, C15, Q-019 option C | FOUNDER | n/a | n/a |
| Platform rolesplit run, B1, B2, B3, B4, platform switch run, N7 run, Q-019 read | TEST-HOST | n/a (evidence is registered after H0) | n/a |

Counts: **9 agent-executable-now items** (A1' in flight plus A2, A3, A4, A5, A6, A7, A8, A9; A5 has a Clinic and a Workspace slice). **MUST_LAND_PRE_H0: 8** (A1', A2, A3, A4, A5-Clinic, A6, A7, A8). **POST_H0_OK: 2** (A5-Workspace, A9). Nothing among them is NOT_RELEVANT except mailbox-only requests.

## 6. Single next action

Coordinator mailbox ruling (no PR) on the F7 hold ORDER: either (a) request the seven new pre-H0 PRs now, starting with **A2** (root of the chain, no dependency, unblocks A5, A6, A7), and A8 option Z in parallel; or (b) proceed with H0 and schedule exactly one H1 bundling A1' to A8 before the SSO-1 sitting. Recommendation: (a) for A2, A3, A4 and a ruling on A8 first, because the founder's single sitting plan (F5) must equal the final document set; do not let the founder apply a plan that is rebuilt a day later.

## 7. Non-claims and open points

No window opened, no TEST or LIVE command, no revocation. Whether role `kiorly_platform` exists on TEST, whether a TEST release already carries profile `marketplace-split`, whether the `b2` image path under option Z works, the exact count of new documents in A7, and whether any criterion strictly needs the platform switch before C15 (C1 sheet notes there is no platform document, the N7 prerequisite and C02's real isolation do) are UNVERIFIED. Four statuses: implementation of A2 to A9 NOT_STARTED; TEST NOT_RUN; LIVE untouched; activation NOT_ACTIVE.
