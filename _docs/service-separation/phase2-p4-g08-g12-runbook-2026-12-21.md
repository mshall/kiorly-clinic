# Phase 2 P4 — G08 and G12 TEST drill runbooks (separated architecture, 2026-12-21)

> **Status:** **DOCS ONLY / UNVERIFIED (from docs) — nothing executed.** No drill, preflight, probe, baseline, container command, TEST call or AWS call was run; no evidence JSON was written; no gate status changed; no flag was read or flipped; no product code changed. **0/2 gates passed; both drills are BLOCKED.**
> **Scope:** `_docs/service-separation/phase2-p4-g08-g12-runbook-2026-12-21.md` (new file only) · **As of:** 2026-12-22 (GST) · **Branch:** `deepseek/p4-runbook` · **Worktree:** `_worktrees/kiorly-clinic/deepseek-p4-runbook` at start SHA `0e9b2c89`.
> **One-line key result:** G08 is blocked on a **scope conflict** (Hub/Pharmacy Switch ownership vs provider-side answerer), **Hub not deployed/qualified on TEST**, and **two writers**; G12 is blocked on the **missing provider-side signed-snapshot consumer + persisted LKG cache** (`ab6e41e2`, plan row 3) and the **24 h `KIORLY_FLAGS_MAX_STALE_MS` window**. Neither drill may run until the coordinator posts **`SEPARATION VERIFIED on TEST | evidence`** and the per-gate prerequisites below are closed. This runbook defines the read-only preflight, the gated injection/probe sequence, acceptance/PASS thresholds, evidence skeleton, blockers, owners and rollback for each gate.

## 0. Authority, labels and rules that apply to both drills

- **Sources of truth:** [`phase2-p4-startnow-prep-2026-12-21.md`](./phase2-p4-startnow-prep-2026-12-21.md) (readiness/gap analysis, prep as-of 2026-12-22T02:32 GST), [`phase2-plan-2026-12-21.md`](./phase2-plan-2026-12-21.md) §7 P4 (plan as-of 2026-12-21T19:37Z), and the separation-drills conventions read read-only from `kiorly-workspace` (`origin/main` `014e75f2`): `_docs/separation-drills/TEST-RUNBOOK.md`, `_docs/separation-drills/README.md`, `platform/test/separation-drills/specs/g08.json`, `specs/g12.json`, `test-preflight.mjs`, `runner.mjs`, and the `G07-20261220T1640Z.json` / `attribution-20261221T165029Z.json` evidence examples. The workspace working tree did not contain `TEST-RUNBOOK.md`; it was read from `origin/main` via `git show` only. No workspace or external tree was modified.
- **Recorded gate state (not re-verified live):** evidence ledger `2026-12-21T05:26Z` — **G08 NOT_STARTED**, **G12 NOT_STARTED**; launch manifest generated `2026-12-19T17:10Z` — both **NOT_RUN**, `evidence: null`, `requiredEvidenceKinds: ["REAL_TEST"]`, `reviewerRequired: true`; DS-1 specs `g08.json` / `g12.json` — `status: "BLOCKED"`; workspace evidence listing at `014e75f2` — **G08 0 artifacts, G12 0 artifacts**. Ledger README was not found (recorded source gap).
- **Trigger:** `SEPARATION VERIFIED on TEST | evidence` was **not posted** in the docs/mailbox read (through `20261222T0030Z`); `PROVIDER ZONE REMOVED | sha` and `provider routed on TEST` were not announced either. Until the coordinator posts the trigger, only Start-now rows 1–3 may run; this file is the docs slice and runs nothing.
- **Gate-name collision:** drill G08/G12 here are separation-drill gates G06–G13, **not** KFB acceptance G07/G08.
- **Honesty rule (DS-1 README/TEST-RUNBOOK + runner `mayReportPass`):** a drill is PASS only from a **real AWS TEST run** with a recorded evidence artifact whose `kind === "REAL_TEST"`, `mockOnly !== true`, and non-empty `artifact`. Mock/fixture/offline/local/partial observations never count. Missing prerequisites are recorded **BLOCKED with the exact blocker**; a failed expectation is **FAIL**; an incomplete in-window drill is **PARTIAL/BLOCKED**, never PASS. The **coordinator records the gate row**; the worker does not self-PASS.
- **Hard limits:** AWS **TEST only**; synthetic data only; no production/Huawei/live pilot/Dr Ahmed data; no real patients, payments/messages or PHI in logs/evidence; never bypass MFA/TOTP; never enable or flip `PROVIDER_SITES_ENABLED`, `platform.i18n_fr`/`es`, any `LAUNCH_LOCKED`/founder-gated flag, or (for G08) `clinic.migration_hub_v1` / `migration.hub.enabled`; no secrets/tokens/OTP digits in repos, messages or evidence; never paste raw Caddy logs (they can embed `X-Origin-Secret`); one drill at a time; do not touch marketplace #465 or provider/package PRs; do not modify provider, marketplace, Hub or workspace repos from this lane.
- **Evidence location:** `_docs/separation-drills/evidence/GNN-<utc>.json` in `kiorly-workspace` (not in this Clinic repo). Timestamps UTC; `buildId` is the 40-hex commit from `https://admin.test.kiorly.com/build-id.json`.
- **Read-only blocks below are instructions for a future authorised operator; they were not executed in this task.**

### 0.1 Common read-only preflight (run before either drill; record outputs in the artifact)

1. **Re-read the coordination state (read-only):** latest `origin/main` of this repo, `_docs/LLM_HANDOFF.md` §0b, `_docs/agent-mailbox/`, the coordinator's `SEPARATION VERIFIED on TEST | evidence` posting and its evidence reference, the gate ledger/manifest state, and PR #465/provider deploy state. Record the exact mailbox filename/reference and timestamp in the evidence. No trigger or no gate-specific lock = **STOP (BLOCKED)**.
2. **TEST build-id (READY required before and unchanged after):**
   ```bash
   curl -fsS https://admin.test.kiorly.com/build-id.json
   ```
   Record `buildId` (must match `^[0-9a-f]{40}$`) and `builtAt`. Docs conflict on the current TEST build (`9417b708` vs `78a453b4` in 21 Dec notes); **the live read is authoritative** — never reuse a stale number from this document.
3. **DS-1 preflight script** (from a `kiorly-workspace` checkout; it refuses any URL other than `https://admin.test.kiorly.com/...`):
   ```bash
   node platform/test/separation-drills/test-preflight.mjs --gate G08 --expect <coordinator-announced-sha> --json
   node platform/test/separation-drills/test-preflight.mjs --gate G12 --expect <coordinator-announced-sha> --json
   ```
   Run the one for the gate being drilled. Exit `0` = **READY**; exit `2` = **BLOCKED** with reason (do not run a drill while BLOCKED). `GATES` includes `G08` and `G12` (read from `test-preflight.mjs` at `origin/main`). Re-run if the TEST build changes mid-run; record the buildId before/after in the artifact.
4. **One drill at a time; coordinator-approved window and restore plan recorded** before any injection. Record the approving message reference, window start/end, stop set, restore owner and rollback trigger.
5. **Read-only container/runtime baseline** via the coordinator-approved SSM path on the AWS TEST host (`i-0823d9ef0bcda4a52`, account `990597228737`, `eu-central-1`, `AWS-RunShellScript` — as recorded in the attribution evidence): record `docker ps` names/images/status for `kx-test-platform-api-1` and `kx-test-platform-provider-1`; record both containers' eth0 rx/tx byte counters from `/proc/net/dev` (see G12 §2.3; never run host `tcpdump` — AppArmor orphan caveat). Record running state only; do not stop anything in preflight.
6. **Secret/PHI hygiene check:** artifact/notes carry only status codes, byte sizes, body SHA-256, cache headers, container counters/state, timestamps, build/flag names and values; no tokens, cookies, OTP, raw headers with origin secrets, or raw Caddy logs.

---

## 1. G08 — Switch / Migration Hub independent of Marketplace

### 1.1 Purpose and gate definition

**Purpose:** prove the Kiorly Switch / Migration Hub path does not depend on the monolith/Clinic so that a Clinic outage does not stop migration/Switch work. **But the gate has two conflicting definitions; the run cannot be designed or judged until the coordinator locks one in the mailbox (plan row 2 acceptance).**

| Source (date) | Wording | Expected answerer / stop set |
|---|---|---|
| Launch manifest G08 (`2026-12-19T17:10Z`) | "Stop Clinic; run a complete independent Pharmacy Switch and another product; no Clinic dependency or second job writer" | owner `switch lane`; repos `kiorly-clinic`, `kiorly-migration-hub`, `kiorly-pharmacy`; Hub is the only writer of jobs, stages and checkpoints; Clinic migration-service ownership not qualified for distributed deployment |
| DS-1 `specs/g08.json` + DS-1 README (20 Dec) | "Kiorly Switch / Migration Hub independent of Marketplace (Clinic down)"; injected failure: "Stop Clinic; run a complete independent Pharmacy Switch and another product migration." | Hub reachable on TEST; second product (Pharmacy) migration job available; Pharmacy Switch completes with Clinic down; Hub is the only writer; no Clinic dependency; no second job writer; spec `BLOCKED` |
| Plan §7(a) line 197 + row 5 (`2026-12-21T19:37Z`) | "G08 (Switch independent of Marketplace): the Switch/Hub flow must answer from the provider side while marketplace (`kx-test-platform-api-1`) is stopped" | provider `kx-test-platform-provider-1` vs stopped `kx-test-platform-api-1`; plan flags the wording difference and requires coordinator lock; no MFA-gated privilege in the flow |

**Reading A — Hub/Pharmacy ownership e2e (manifest/DS-1):** stop "Clinic" as the locked stop set; run a complete independent Pharmacy Switch plus a second product migration through the Hub; Hub is the only writer. Pass needs real Hub jobs and single-writer proof. This is not a provider-HTTP-route test.

**Reading B — provider-side answerer (plan §7(a)):** stop `kx-test-platform-api-1`; the locked Switch/Hub flow answers/completes from the provider side. Provider source has **no `migration-hub`/`switch`/`hub` module** recorded; `/api/v1/specialties` and `/api/v1/care-types` are catalog routes with no recorded Switch/Hub semantics and are **not G08 evidence unless the coordinator explicitly defines the G08 flow as those route families**. If the locked definition stays literal and no such provider flow exists, record **FAIL/BLOCKED**, never PASS.

Recorded gate state: ledger G08 **NOT_STARTED**; manifest **NOT_RUN**; DS-1 spec **BLOCKED**; workspace evidence **0 G08 artifacts**.

### 1.2 Prerequisites (all read-only-checkable before injection)

| ID | Prerequisite | Recorded state (UNVERIFIED, from prep `2026-12-22T02:32 GST`) | Owner / closes by |
|---|---|---|---|
| G08-P1 | **Coordinator scope lock in mailbox:** governing definition (A or B or explicit hybrid with pass criteria per part), exact flow, endpoints + method/body, expected answerer, host(s), stop set, permitted role, window | **OPEN** — not confirmed; plan flags ambiguous scope | `claude-coordinator` (request from DeepSeek) |
| G08-P2 | Trigger `SEPARATION VERIFIED on TEST | evidence` | **Not posted** through 00:30Z 22 Dec | coordinator |
| G08-P3 | If provider-side reading: `PROVIDER ZONE REMOVED | sha` and `provider routed on TEST` | **Not announced**; marketplace #465 DRAFT head `d747a448`; provider TEST deploy blocked on missing `AWS_DEPLOY_ROLE_ARN` secret + IAM role trust; provider CI red only on `no-copies` (circular with #465) | provider/marketplace lanes (`ab6e41e2`, `aa724` per plan — hold on touching #465/provider packages) |
| G08-P4 | Hub reachable on TEST with PostgreSQL store + receivers verified | **Not met / UNVERIFIED.** Hub Waves 0–9 FIXTURE_TESTED; cutover worker/six vertical adapters SCAFFOLD; Hub PR #10 `e38c88b` durable file-journal store FIXTURE_TESTED, not deployed, not Postgres; desktop agent BLOCKED_EXTERNAL; enablement NO-GO for live PHI; no Hub TEST URL/health recorded | Hub/switch lane (coordinator to confirm named owner) |
| G08-P5 | Hub is the **only writer** of jobs, stages and checkpoints; Clinic ownership retired/delegated | **Not met.** Clinic still calls `prisma.mhMigrationJob.create`, `prisma.mhStageEvent.create`, `mhMigrationJob.update` at multiple sites; no Hub client/URL/env in Clinic; Hub traceability F02 "Two writers exist today"; Hub fencing FIXTURE_TESTED only; `clinic.migration_hub_v1`/`migration.hub.enabled` OFF, module `TEMPORARY_FACADE` (ADR-211) | Clinic + Hub integration owners via coordinator |
| G08-P6 | Second product (Pharmacy) migration job + another product migration available on TEST | **UNVERIFIED.** Six vertical adapters SCAFFOLD; no live domain import path; synthetic adapters (`SyntheticFutureProductAdapter`, `XX_SYNTHETIC`) exist in fixtures only; no TEST Pharmacy migration job recorded | Hub/switch lane + coordinator |
| G08-P7 | Flow auth without MFA/TOTP-gated privilege; permitted synthetic role/session named | **Unpinned.** No permitted Hub/Clinic role documented; if flow needs a marketplace-issued session it cannot pass with marketplace stopped | coordinator (scope lock) |
| G08-P8 | Read-only preflight READY: `build-id.json` 40-hex recorded before/after; `test-preflight.mjs --gate G08` exit 0 | Docs-time build conflict (`9417b708` vs `78a453b4`) → re-read live | DeepSeek (runner) |
| G08-P9 | Provider build/CI/deploy healthy if scope needs provider | **Red/blocked per P3** | provider lane |
| G08-P10 | No flag/gate bypass; synthetic fixtures only | Founder gates unchanged; `clinic.migration_hub_v1` / `migration.hub.enabled` OFF default — drill must not flip | all |

### 1.3 Read-only preflight and candidate endpoints (no injection)

Run only §0.1 + the following after scope lock and trigger. **All endpoints below are candidates from source/docs; reachability on TEST is UNVERIFIED and none is a confirmed G08 scope.**

- **If Reading A (Hub) is locked — Hub API candidates** (`kiorly-migration-hub` `apps/migration-api/src/http-app.ts`, read at worktree `claude-mh-sup02-start` @ `e04008b`, 19 Dec; "Authenticated-ready routes; synthetic jobs only; no PHI"):
  - Health/read-only candidates: `GET /health/live` or `GET /api/v1/migration/health/live`; `GET /api/v1/migration/ready` or `GET /health/ready`; `GET /api/v1/migration/jobs`; `GET /api/v1/migration/jobs/:id`.
  - State-changing candidates for the locked flow only (not preflight): `POST /api/v1/migration/jobs`; `POST /api/v1/migration/jobs/:id/transition`; lease/release; cutover/rehearse; rollback/rehearse.
  - Web/Switch TEST design hosts (reachability UNVERIFIED, likely not live; product design only, no prod DNS): `https://business.test.kiorly.com/switch`, `https://switch.test.kiorly.com`. Hub has **no TEST URL/health recorded** — the coordinator must name the exact host/port; if none answers, record **BLOCKED**.
  - Clinic façade candidates — **do NOT use as Hub answerer or provider-side route**: `migration-hub.controller.ts` under JWT + feature guard (`clinic.migration_hub_v1` OFF), `TEMPORARY_FACADE`, Clinic-owned DB writes remain. `migration-hub` module is absent from marketplace `apps/api/src`.
- **If Reading B (provider answerer) is locked — provider-routed candidate HTTP probes by host** `api.test.kiorly.com`:
  ```bash
  curl -sS -D - -o /dev/null "https://api.test.kiorly.com/api/v1/specialties?cb=$(uuidgen)"
  curl -sS -D - -o /dev/null "https://api.test.kiorly.com/api/v1/care-types?cb=$(uuidgen)"
  curl -sS -D - -o /dev/null "https://api.test.kiorly.com/api/v1/health/ready"
  ```
  Record status, byte size, `x-cache` header, timestamp. Reference observations (21 Dec): specialties `200` / 2813 B / sha256 `3a9c5151ff78764bfb21dbea98023fc1d3fe6077ea5a1f1e8d67072ebd0d8186`; care-types `200` / 479 B / sha256 `ad92299284d9bae8492031c5918c5e5f29b598da508804f7bb287bb9ac1282a7`; monolith control `/api/v1/health/ready` `200` / 18 B. These are **catalog routes, not recorded Switch/Hub flows**; they only become G08 probes if the coordinator explicitly locks them as the G08 route families. `GET /api/v1/public/provider-sites/robots.txt` → `403 FEATURE_DISABLED` (founder gate → record BLOCKED, never exercise as passed).
- **Role/session preflight:** obtain only the coordinator-named synthetic, non-MFA role/session if the locked flow requires auth. If the only path is a marketplace-issued session or a TOTP/MFA-gated role, stop: with marketplace stopped it cannot pass → record **FAIL/BLOCKED**, no bypass.
- **State baseline:** record the pre-injection baseline of the locked flow while both services are up (statuses, bodies/digests, job IDs/state if Reading A, flag state OFF for the façade flags, container states, eth0 counters). For an authenticated route, do not echo tokens in evidence. If the locked flow has no read-only baseline (stateful job), record the planned synthetic fixture IDs and cleanup before creating anything.

### 1.4 Injection and probe sequence — ONLY after `SEPARATION VERIFIED` + coordinator scope lock + prerequisites + approved window

1. **Re-confirm gates:** trigger reference, scope-lock mailbox reference, preflight READY, buildId before, window approval, stop set, roles. Any missing → STOP/BLOCKED before injection.
2. **Baseline (both services up):** execute the locked read-only/flow baseline per §1.3; record response status/size/sha256/cache header, timestamp, job/state baseline, flags, container states and eth0 rx/tx snapshot for `kx-test-platform-api-1` and `kx-test-platform-provider-1`.
3. **Inject the locked failure only:** stop exactly the coordinator-locked container(s) — plan row 5 wording is `kx-test-platform-api-1`; manifest/DS-1 wording is "Clinic" per locked definition. Use the approved TEST operator/SSM path; record command/actor/time and verify stopped state. Do not stop any additional service. One drill at a time.
4. **Verify outage state:** stopped container not running; provider (if in scope) running; for Reading B confirm marketplace-owned control path `/api/v1/health/ready` is unavailable and that the provider zone is gone/routed (Caddy `lb_policy first` can fall back to platform-api within `lb_try_duration 2s`; if fallback serves a provider-only path, that is a finding/FAIL, never PASS). For Reading A confirm Clinic/Hub reachability per lock.
5. **Run the locked flow / probes while the failure is active:**
   - Reading B (provider-side): for each locked request, cache-busted `?cb=` GETs, require `x-cache: Miss from cloudfront`, **N=10** per route family for attribution; capture status, byte size, body sha256, timestamp; read eth0 rx/tx counters before/after each burst and a quiet baseline (same method as G12 §2.3) to attribute the answerer to `kx-test-platform-provider-1` (target tx increase; non-target api delta ≈ background/zero). A public 200 alone proves nothing about answerer or flag state. Record the locked Switch/Hub flow answer (expected answerer/status per lock). If the flow needs the stopped marketplace/session, record **FAIL/BLOCKED**.
   - Reading A (Hub/Pharmacy ownership): run the locked synthetic Pharmacy Switch + another product migration through the confirmed Hub host using the confirmed permitted role; do not fabricate a real Pharmacy job if no fixture exists. Record each step's status/response digest, job/stage/checkpoint IDs, writer identity/ownership signal (writer id/lease/outbox/traceability signal as locked), and evidence that the stopped Clinic path was not called. Record "Hub is only writer / no second job writer" from the locked observable (e.g. writer field, absence of Clinic writes, Hub fencing). If Hub is unreachable or the second product job is absent, record **BLOCKED** with exact blocker; do not substitute synthetic fixtures for a TEST run.
   - If a locked step is founder-gated (`PROVIDER_SITES_ENABLED`, MFA/TOTP privilege), record `status: "BLOCKED"` with the gate id and observed 403/denial; do not bypass. Any such required step makes the gate not PASS.
6. **Restore:** restart the stopped container(s) via the approved path (reverse order); record timestamps. Verify health/ready, `docker ps` running state, locked job records read-back (Reading A) / provider health and baseline probes (Reading B), flag state unchanged (façade flags still OFF), buildId after unchanged. Any residue (created synthetic job IDs, leases) recorded in cleanup; do not destructive-delete schema or real data.
7. **Verdict + artifact:** write `_docs/separation-drills/evidence/G08-<utc>.json` with §1.6 fields. Verdict `PASS` only if every locked check is `ok: true`, `skipped` is empty, and no required step is BLOCKED. Otherwise `FAIL` (unexpected behaviour), `BLOCKED` (prerequisite missing) or `PARTIAL` (incomplete in-window observation). Propose the gate row to the coordinator; coordinator alone records it. Do not flip the DS-1 spec status unless the coordinator's process directs it after a valid artifact exists.

### 1.5 Acceptance criteria and PASS thresholds

1. **Pre-run validity:** coordinator scope lock exists in the mailbox with definition reading, exact flow/endpoints/method/body, expected answerer, host, stop set, role, window; trigger posted; preflight READY; approved window recorded.
2. **Artifact validity:** path `_docs/separation-drills/evidence/G08-<utc>.json`; `gate === "G08"`; `kind === "REAL_TEST"`; `mockOnly === false`; `environment === "AWS TEST"`; 40-hex `buildId`; `startedAt`/`finishedAt`; non-empty `artifact`; `checks[]` each with `name`/`request`/`observed`/`expected`/`ok`; `verdict`; `cleanup[]`; `skipped` empty. Mock/local/fixture-only observations never count; `mayReportPass` requires a real artifact.
3. **Behavior — Reading A (manifest/DS-1 locked):** with Clinic stopped per lock, a complete independent **Pharmacy Switch completes** and **another product migration completes**; **Hub is the only writer of jobs, stages and checkpoints**; **no Clinic dependency** and **no second job writer** demonstrated by the locked observable; synthetic data only.
4. **Behavior — Reading B (plan §7(a) locked):** with `kx-test-platform-api-1` stopped, the **locked Switch/Hub flow answers/completes from the locked expected answerer** (provider side), attributed to `kx-test-platform-provider-1` via eth0 counters + stopped api state (and cache header where HTTP), expected status/body per lock, no Caddy fallback 200 masquerading as success; if no provider-side Switch/Hub flow exists, this cannot PASS — record FAIL/BLOCKED.
5. **Attribution and restore:** attribution recorded by the locked method (eth0 counters/container state for HTTP; writer/ownership signal for Hub); after restore job records/health verified; buildId unchanged (or recorded change); flags unchanged; cleanup listed; gated steps BLOCKED with gate id.
6. **PASS threshold:** **all** locked checks pass (100%, no exceptions), **`skipped` = 0**, **0** required gated steps left unexercised, artifact valid, coordinator records gate row. A PARTIAL result or any skipped/blocked required step is **not PASS**. There is no numeric byte threshold recorded for G08; use the locked method and record raw counters/quiet drift.

### 1.6 G08 evidence JSON skeleton (template only — not an artifact)

Placeholders are literal; do not write this template to `evidence/`. Keep DS-1 required shape and add only additive traceability fields (G07 evidence precedent: `gate`, `title`, `kind`, `mockOnly`, `environment`, `buildId`, `startedAt`, `finishedAt`, `artifact`, `injection`, `checks[]`, `verdict`, `cleanup`, optional `notExercised`/`notes`).

```json
{
  "gate": "G08",
  "title": "Kiorly Switch / Migration Hub independent of Marketplace (Clinic down)",
  "kind": "REAL_TEST",
  "mockOnly": false,
  "environment": "AWS TEST",
  "buildId": "<40-hex from build-id.json>",
  "builtAt": "<utc from build-id.json>",
  "buildIdBefore": "<40-hex>",
  "buildIdAfter": "<40-hex>",
  "buildUnchanged": true,
  "startedAt": "<utc>",
  "finishedAt": "<utc>",
  "artifact": "_docs/separation-drills/evidence/G08-<utc>.json",
  "trigger": { "announcement": "SEPARATION VERIFIED on TEST | evidence", "reference": "<mailbox/evidence ref>" },
  "scopeLock": {
    "mailboxRef": "<coordinator message>",
    "reading": "A_HUB_PHARMACY_OWNERSHIP | B_PROVIDER_ANSWERER | HYBRID_LOCKED",
    "flow": "<exact locked flow name>",
    "endpoints": ["<METHOD path>"],
    "expectedAnswerer": "<kx-test-platform-provider-1 or Hub deployment/role locked>",
    "hosts": ["<locked TEST host>"],
    "stopSet": ["<locked containers/processes>"],
    "permittedRole": "<non-MFA synthetic role/session or none>",
    "window": { "startUtc": "<utc>", "endUtc": "<utc>", "approvedBy": "<coordinator>" }
  },
  "injection": "<approved TEST stop command/action, actor, stoppedAt, restoredAt>",
  "environmentDetail": { "accountId": "990597228737", "region": "eu-central-1", "host": "<approved TEST host>", "containersStopped": ["<locked>"], "containersRunning": ["kx-test-platform-provider-1"] },
  "baseline": { "beforeInjection": ["<probe/state records>"] },
  "attribution": {
    "method": "<eth0 per-container counters via SSM and/or locked Hub writer-ownership signal>",
    "n": 10,
    "cacheHeaderRequired": "Miss from cloudfront",
    "quietBaseline": { "fromUtc": "<utc>", "toUtc": "<utc>", "counters": { "kx-test-platform-provider-1": { "rxDelta": 0, "txDelta": 0 }, "kx-test-platform-api-1": { "rxDelta": 0, "txDelta": 0 } } },
    "bursts": [ { "route": "<locked path>", "targetAnswerer": "<container>", "txDeltaTarget": 0, "txDeltaOther": 0 } ]
  },
  "writerProof": { "hubJobIds": ["<synthetic id>"], "writerSignal": "<as locked>", "clinicWritesObserved": 0, "secondWriterObserved": false },
  "checks": [
    { "name": "<step/probe name>", "request": "<METHOD url/path or job action>", "observed": "<status/body digest/state>", "expected": "<locked expected>", "answerer": "<container or Hub>", "ok": true }
  ],
  "skipped": [],
  "gatedSteps": [ { "step": "<step>", "gateId": "<PROVIDER_SITES_ENABLED etc.>", "observed": "<403/denial>", "status": "BLOCKED" } ],
  "verdict": "PASS | PARTIAL | FAIL | BLOCKED",
  "cleanup": ["<restored container(s), timestamps, health/ready, job read-back, flags unchanged, buildId unchanged, residue>"],
  "notes": "<UNVERIFIED facts, deviations, coordinator refs; no secrets/PHI>"
}
```

### 1.7 G08 blocked items and owners

| ID | Blocker | Owner | Status (recorded) |
|---|---|---|---|
| G08-B1 | **Scope conflict:** Hub/Pharmacy Switch ownership e2e with Clinic stopped (manifest 19 Dec; DS-1 spec 20 Dec) vs "answer from provider side while `kx-test-platform-api-1` is stopped" (plan 21 Dec 19:37Z). Flow, endpoints, expected answerer, host, stop set, permitted role, window unpinned | `claude-coordinator`; DeepSeek sends the prep §3.7 scope-lock questions and records the reply | **OPEN** — blocks row 2 and all of row 5 |
| G08-B2 | **Hub not deployed/qualified on TEST:** Waves 0–9 FIXTURE_TESTED; cutover worker/adapters SCAFFOLD; file-journal store merged FIXTURE_TESTED not deployed/not Postgres; store/identity/Clinic ownership not qualified; no Hub TEST URL/health recorded | Hub/switch lane (coordinator to confirm named owner) | **BLOCKED** |
| G08-B3 | **Two writers exist:** Clinic still creates/updates `mhMigrationJob`/`mhStageEvent`; no Hub client/URL in Clinic; Hub fencing FIXTURE_TESTED only; `clinic.migration_hub_v1` OFF; ADR-211 façade | Clinic + Hub integration owners via coordinator | **BLOCKED** |
| G08-B4 | **Trigger / separated runtime absent:** no `SEPARATION VERIFIED`; no `PROVIDER ZONE REMOVED`/routed; #465 DRAFT head `d747a448`; provider TEST deploy blocked on missing `AWS_DEPLOY_ROLE_ARN` + IAM trust; CI `no-copies` circular | coordinator + provider/marketplace lane (`ab6e41e2` / `aa724` per plan) | **BLOCKED** |
| G08-B5 | **No confirmed non-MFA auth role/session path;** DS-1 harness has no TEST access; marketplace-issued session would fail with marketplace stopped → FAIL/BLOCKED | coordinator (scope lock) | **OPEN** |
| G08-B6 | **Second product (Pharmacy) migration job + another product migration on TEST not evidenced;** adapters SCAFFOLD; synthetic fixtures only | Hub/switch lane + coordinator | **UNVERIFIED** |
| G08-B7 | **Provider-side reading has no known Switch/Hub endpoint;** provider `apps/api/src` has no migration/switch/hub module; catalog routes are not G08 evidence unless coordinator defines them so | coordinator to redefine or provider lane to deliver (outside DeepSeek scope) | **BLOCKED** |
| G08-B8 | **Capacity / ownership hold:** `ab6e41e2` on provider/package PRs; `aa724` on #465; nobody touches #465 or provider/package PRs; DeepSeek cannot edit provider/package/Hub repos | coordinator | **HOLD** |

**Owners summary:** plan row 2 (scope lock + synthetic flow script) and row 5 (run G08 on TEST) — **DeepSeek** (runs; script only after lock). Coordinator — scope lock, trigger, window approval, gate row. `ab6e41e2` — provider/package lane / provider-side readiness; `aa724` — #465 per plan. Hub/switch lane — Hub TEST deployment, PostgreSQL store/receivers, single-writer/ownership retirement, Pharmacy + second product fixtures. Founder — any gated flag/role; none may be enabled for this drill.

### 1.8 G08 hazards and rollback

- **Stopping `kx-test-platform-api-1` also takes marketplace and the ops console down**; during the window expect client/ops failures. Choose the coordinator-approved window, one drill at a time, and restore as soon as the probes finish. Never run while another deploy/drill is active.
- **Caddy fallback:** `lb_policy first` can fall back to platform-api within `lb_try_duration 2s`; a provider-only path answered 200 by fallback is a **finding/FAIL**, not PASS. Before any run confirm provider zone removed/provider routed as required and attribute by counters/container state, not by status alone.
- **Wrong stop set:** stop only the locked container(s); stopping provider/Hub/DB instead invalidates the drill and can disrupt other services. Verify read-only state before and after.
- **Two writers / synthetic data:** do not drive real migrations or use real patient/Pharmacy data; if two-writer state is observed, record it as FAIL/BLOCKED evidence — do not try to fix code or flip `clinic.migration_hub_v1`/`migration.hub.enabled` in the window. Never touch #465 or provider/package PRs.
- **Auth/gates:** never bypass MFA/TOTP or use a privileged role; never enable `PROVIDER_SITES_ENABLED`; record gated steps BLOCKED with gate id.
- **Secret hygiene:** no tokens/cookies/OTP in command output or evidence; if a response body is logged, keep only size/sha256 or synthetic non-PHI excerpts.
- **Rollback:** restart the stopped container(s) in reverse order through the approved TEST path; verify `docker ps`, provider/marketplace health, `/api/v1/health/ready` control path, locked flow baseline/job read-back, flags still OFF, `build-id.json` unchanged; record timestamps and any residue (synthetic job IDs/leases). If restore fails, an unexpected host/build appears, or job records are inconsistent: **stop probing, escalate to the coordinator, record the incident and verdict not PASS**; do not retry-loop destructive actions or roll back schemas (plan row 10 is a held gate). A failed restore leaves the gate not PASS.

---

## 2. G12 — Control Center outage with signed last-known-good flags

### 2.1 Purpose and gate definition

**Purpose:** prove that after separation the provider service evaluates flags from its **own signed snapshot + persisted last-known-good (LKG) cache** when the Control Center (marketplace platform-api) is unreachable: routine provider operations keep working with last-good ordinary flags, launch-locked flags fail closed (OFF) when stale/expired or on a managed cold start with no snapshot, a tampered cache is ignored, and the snapshot refreshes after restore. **No flag is flipped by the drill.**

| Source (date) | Wording / expected behaviour | Delta to lock |
|---|---|---|
| Launch manifest G12 (`2026-12-19T17:10Z`) | "Stop Control Center and shared dependencies: safe degradation, isolation, authorization expiry, recovery; security failures fail closed"; owner `platform lane`; repos `kiorly-marketplace`, `kiorly-account`, `kiorly-clinic`; status NOT_RUN; dependsOn flags/config; reviewerRequired | Older broader wording: shared dependencies, authorization expiry, `kiorly-account` |
| DS-1 `specs/g12.json` (20 Dec) | "Control Center outage with last-known-good flag snapshot, restrict-only flags"; stop Control Center and shared dependencies; attempt flag reads and an authorization expiry; routine provider ops continue on LKG; no flag changes possible; "launch-locked flags stay at their last value"; no privilege widened; security failures fail closed; precondition includes a restrict-only flag; spec BLOCKED | **Drift (i):** "stay at last value" vs plan/LKG "beyond max stale launch-locked evaluate OFF". **Drift (ii):** shared dependencies/authorization expiry/restrict-only flag are in DS-1/manifest but not in plan row 6 steps |
| Plan §7(a) line 198 + row 6 (`2026-12-21T19:37Z`) | Control plane in marketplace platform-api serves the signed flag snapshot; after separation provider must evaluate from its own persisted LKG cache. Expected: control plane unreachable → provider-routed requests still answer with last-known-good ordinary flags; beyond `KIORLY_FLAGS_MAX_STALE_MS` (default 24 h) launch-locked flags evaluate OFF; managed cold start with no snapshot evaluates launch-locked OFF; tampered cache ignored (COLD); after restore snapshot refreshes. Fixture `ff-lkg-cache.node.test.ts` offline only | **Newer, likely operative** provider-LKG wording; wording drift must be locked with coordinator (and DS-1 spec aligned) before run |
| [`LKG_FLAG_CACHE_AND_MARKETPLACE_CALLS.md`](./LKG_FLAG_CACHE_AND_MARKETPLACE_CALLS.md) (committed 2026-12-20T21:54+01) | Stage 1 LKG cache: `snapshotMeta().cacheState` ∈ `UNMANAGED`/`COLD`/`FRESH`/`STALE`/`EXPIRED`; `KIORLY_FLAGS_MAX_STALE_MS` default 24 h, `0` = unbounded; beyond it launch-locked flags evaluate OFF, ordinary flags keep last values; managed = `KIORLY_CONTROL_PLANE_URL` or `KIORLY_FLAGS_URL` set or snapshot exists; managed cold start with no snapshot/cache → `COLD`, launch-locked stay OFF; persisted copy failing signature verification ignored (`COLD`); poll breaker: after 3 consecutive failures probe every 5 min instead of every 30 s; `meta()` carries `refreshOk`, `refreshFailed`, `consecutiveFailures`, `servedStaleReads`, `breakerOpen`, `launchLockedHeldOff`; state-change logs once per transition; offline stub tests | Reference semantics — **BUILT / FIXTURE_TESTED only**; not run live on TEST; no PHI in metrics/logs |

Recorded gate state: ledger G12 **NOT_STARTED**; manifest **NOT_RUN**; DS-1 spec **BLOCKED**; workspace evidence **0 G12 artifacts**.

### 2.2 Prerequisites (all read-only-checkable before injection)

| ID | Prerequisite | Recorded state (UNVERIFIED, from prep `2026-12-22T02:32 GST`) | Owner / closes by |
|---|---|---|---|
| G12-P1 | Trigger `SEPARATION VERIFIED on TEST | evidence` | **Not posted** through 00:30Z 22 Dec | coordinator |
| G12-P2 | **Provider-side signed snapshot consumer + persisted LKG cache** (plan row 3) | **NOT STARTED / gap confirmed read-only.** LKG implementation and offline fixture live only in the **Clinic** repo: `apps/api/src/feature-flags/kiorly-flag-snapshot.service.ts`, `kiorly-flag-snapshot.ts`, `ff-lkg-cache.node.test.ts` (commit `10bfc278`, doc `61b8be7a`; BUILT/FIXTURE_TESTED offline only). In provider `kiorly-provider-services` main `719e7e06` there is **no `feature-flags` directory**; worktree `agent-psvc-s4-ts` @ `1c36f2c` vendors `@kiorly/platform/control-plane/control-plane-public`; its `FlagsService` reads local Prisma flags with a ~1 s in-memory cache, no snapshot poll, no persisted LKG, and no hits for `KIORLY_FLAGS_MAX_STALE_MS`, `KiorlyFlagSnapshot`, `cacheState`, `launchLockedHeldOff`, `servedStaleReads` in provider `apps`/`vendor`. Only the server-side snapshot route exists in vendored platform (`@Public() @UseGuards(ProductKeyGuard) @Get('control/v1/flags/snapshot')`). Placement must be a leaf module (DEFECT-05 barrel-cycle) and no fail-open on managed cold start; newer provider branches not fetched | **`ab6e41e2`** (plan row 3; provider/package hold applies) |
| G12-P3 | Separated, routed runtime on TEST: provider independently deployed; `PROVIDER ZONE REMOVED` / `provider routed on TEST` as applicable | **Not in place per docs.** Provider deploy blocked: missing `AWS_DEPLOY_ROLE_ARN` secret + IAM role trust, `configure-aws-credentials` failed, release skipped, Caddy not flipped; #465 DRAFT `d747a448`; plan-time TEST baseline `9417b708`/provider image `85e0c3cf` with `KX_PROVIDER_SPLIT=on` and specialties/care-types provider-routed, but separated two-service runtime/trigger not announced; builds conflict in later notes → re-read live | coordinator + provider/marketplace lanes (`ab6e41e2` / `aa724` per plan) |
| G12-P4 | Coordinator-approved outage window; one drill at a time; restore plan | **Not requested/granted** in docs read. Stopping platform-api also stops marketplace + ops console | coordinator |
| G12-P5 | Stale/expired probe plan within window | **Open.** Default 24 h `KIORLY_FLAGS_MAX_STALE_MS` cannot be waited out in a window; only an **approved documented override** of that env (approver, value, window, restore) or expiry recorded **PARTIAL/BLOCKED**; fixture evidence alone not gate PASS; cannot flip LAUNCH_LOCKED/founder flags | coordinator (+ founder if required for override) |
| G12-P6 | Read-only attribution method | **Exists / VERIFIED_TEST as method only** (not for G12 yet): per-container eth0 rx/tx via SSM host `i-0823d9ef0bcda4a52`, account `990597228737`, `eu-central-1`; N=10 cache-busted GETs with `x-cache: Miss from cloudfront`; quiet baseline; control path `/api/v1/health/ready`; no per-request attribution header/log. Observed 21 Dec 16:05–16:06Z: 10× specialties provider tx +34,230 B / api 0; 10× care-types provider tx +25,691 B / api 0; control 10× health/ready api tx +7,710 B / provider 0 | DeepSeek runner + approved TEST operator |
| G12-P7 | Preflight build-id before/after; no PHI in logs/evidence; synthetic data only | Build conflict in docs (`9417b708` vs `78a453b4`) → read live `build-id.json`; attribution doc secret-hygiene caveat: never paste raw Caddy logs (embed `X-Origin-Secret`) | DeepSeek runner |
| G12-P8 | Provider CI green / `no-copies` circular resolved; `ab6e41e2` capacity for row 3 | Provider CI red only on `no-copies` because #465 not merged; provider/package PR hold | provider lane + coordinator |
| G12-P9 | Provider-side flag/cache observability (`meta()`/logs carry `cacheState` and counts without PHI) | **Missing** provider-side per docs read; only Clinic implementation has it; no public provider meta endpoint recorded; a 200 response alone does not prove a specific flag value | **`ab6e41e2`** (row 3 acceptance) |
| G12-P10 | Founder gates untouched; flags unchanged | `LAUNCH_LOCKED`, MFA/TOTP, `PROVIDER_SITES_ENABLED`, `platform.i18n_fr`/`es`, production founder-controlled; drills change no flags; restrict-only flag/auth-expiry wording only if coordinator locks it and a non-founder-gated safe check exists | all |

### 2.3 Read-only preflight and endpoints (no injection)

Run §0.1 plus the following after trigger and once **row 3 is confirmed delivered/deployed** by `ab6e41e2`/coordinator. Until then this section is blocked at preflight.

- **Confirm provider LKG delivery (read-only):** get from `ab6e41e2`/coordinator the provider build/SHA containing row 3, the merged acceptance tests (cold start, stale, expired, tampered cache ignored → COLD, recovery, poll breaker), the provider-side observability surface to read `cacheState`/`meta()` counters/logs (PHI-free), and the configured poll/refresh/cache location. Record these in the artifact. No provider observability surface = **BLOCKED** before injection (a public 200 cannot prove flag/cache state).
- **Build + preflight:** `curl -fsS https://admin.test.kiorly.com/build-id.json`; `node platform/test/separation-drills/test-preflight.mjs --gate G12 --expect <coordinator-announced-sha> --json` (exit 0 READY / exit 2 BLOCKED). Confirm the build contains the row-3 provider commit and the separated provider is the one serving the routed probes.
- **Runtime/containers (read-only via approved SSM on TEST host):**
  ```bash
  docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}'
  docker exec kx-test-platform-provider-1 cat /proc/net/dev
  docker exec kx-test-platform-api-1 cat /proc/net/dev
  ```
  Record eth0 rx/tx bytes only (exclude `lo`), container names/images/status, `buildId`. Containers of record: expected answerer `kx-test-platform-provider-1` (provider) and stopped target `kx-test-platform-api-1` (marketplace platform-api / control plane).
- **Provider-routed probe endpoints** at `https://api.test.kiorly.com` (cache-busted unique `?cb=`; require `x-cache: Miss from cloudfront`):
  ```bash
  cb=$(uuidgen)
  curl -sS -D "/tmp/g12-specialties-$cb.h" -o "/tmp/g12-specialties-$cb.b" \
    -w 'status=%{http_code} bytes=%{size_download}\n' \
    "https://api.test.kiorly.com/api/v1/specialties?cb=$cb"
  grep -i '^x-cache:' "/tmp/g12-specialties-$cb.h"
  sha256sum "/tmp/g12-specialties-$cb.b"   # macOS: shasum -a 256
  ```
  Repeat the same pattern with `care-types` and with control `/api/v1/health/ready` (no cache-buster is required for the control; record as-is). Reference observations at 21 Dec 16:05Z (baseline reference only; live data may differ — the **within-run pre-injection baseline** is authoritative for keep-last-good comparisons): specialties 200 / 2813 B / sha256 `3a9c5151ff78764bfb21dbea98023fc1d3fe6077ea5a1f1e8d67072ebd0d8186`; care-types 200 / 479 B / sha256 `ad92299284d9bae8492031c5918c5e5f29b598da508804f7bb287bb9ac1282a7`; control health/ready 200 / 18 B / monolith-only. `careTypes()` evaluates several flags and provider `groupBy`; specialties also touches provider data. **The coordinator must lock which ordinary flag(s) and which launch-locked flag(s) have an observable effect on the chosen probes; a 200 alone does not prove a specific flag value.**
- **Do-not-use surface:** Clinic-side `GET /feature-flags/effective` is monolith/Clinic-side and not provider-routed; it goes down with the control plane. Use only if the coordinator's locked scope explicitly includes "flag reads" and defines how to interpret it; never as provider-side G12 evidence.
- **Flag baseline (read-only):** via the coordinator-approved read-only source, record the full current values of the ordinary flags exercised and every `LAUNCH_LOCKED` flag on TEST before injection. Do not assume launch-locked values; verify them (docs say they are OFF by default on TEST). Never flip any flag. If a launch-locked flag is already OFF, observing OFF during the outage is **not by itself** proof of held-off — the provider's `launchLockedHeldOff` counter/state/log (row 3) or another locked observable is required.
- **Stale-window configuration (read-only):** record `KIORLY_FLAGS_MAX_STALE_MS` baseline (default 24 h = 86,400,000 ms), whether any coordinator/founder-approved documented override is granted, its exact value, approver, window, restore value and method. No approved override → expiry check is not runnable in-window → record **PARTIAL/BLOCKED**; do not set the env on your own. Also record `KIORLY_CONTROL_PLANE_URL`/`KIORLY_FLAGS_URL`/managed configuration and snapshot cache location from the row-3 delivery; confirm managed cold-start and tamper procedures (if approved) before injection.
- **Signed snapshot target:** control plane serves `GET /api/v1/control/v1/flags/snapshot` (vendored platform `control/v1/flags/snapshot` with `ProductKeyGuard`); Clinic snapshot service polls every 30 s with 8 s timeout, ESSENTIAL config, served from cache. Provider consumer must poll the same signed snapshot into its own persisted cache (row 3). Record the observed provider snapshot timestamp/cache state before injection (expected `FRESH`); if not `FRESH` and refreshing, do not start.

### 2.4 Injection and probe sequence — ONLY after `SEPARATION VERIFIED` + row 3 delivered/deployed + preflight READY + approved window

**Phase A — baseline / fresh snapshot (control plane UP):**
1. Re-confirm trigger reference, G12 wording/scope lock, row-3 delivery/build reference, approved window, stop set (`kx-test-platform-api-1` or coordinator-approved isolation), restore owner, override approval (if any) and observability surface. Record `buildId` before, container states/images, config values and flag baseline.
2. Confirm provider cache state is **FRESH** and snapshot was freshly polled (provider `meta()`/logs as delivered by row 3; `refreshOk` true; timestamp within poll cadence). If not observable/not FRESH → **BLOCKED**, do not inject.
3. Run baseline probes (all up): quiet eth0 baseline → **N=10** cache-busted GETs per routed family (`specialties`, `care-types`) requiring `x-cache: Miss from cloudfront` → eth0 counters after; repeat quiet baseline/control path `/api/v1/health/ready` (10×) to validate the attribution method (expected api tx increase, provider ~0 for control; provider tx increase, api ~0 for routed probes). Record status/bytes/sha256/cache headers and the current responses as the last-known-good baseline. Also run any coordinator-locked flag-observable probe. Record launch-locked/ordinary flag values.
4. Confirm the signed snapshot is current (record provider snapshot timestamp/meta); then move immediately to isolation.

**Phase B — isolate the control plane:**
5. Stop **`kx-test-platform-api-1`** (or apply the coordinator-approved isolation of the control plane) via the approved TEST operator/SSM path. Record actor/time and verify the container is stopped while `kx-test-platform-provider-1` stays running. **Hazard:** stopping `kx-test-platform-api-1` also takes marketplace and the ops console down; no direct control path probes should be expected to succeed during the outage. Do not stop the provider, DB or unrelated services.
6. Confirm outage from the control path: `/api/v1/health/ready` (monolith control) becomes unavailable (non-200/timeout) while the provider container is up. If the control plane is not actually unreachable, the drill is invalid — restore/reassess, do not count.

**Phase C — in-window probes (provider-routed, control plane DOWN):**
7. **Stale-but-served / LKG ordinary flags:** with control plane unreachable, probe provider-routed routes (`/api/v1/specialties`, `/api/v1/care-types` and locked flag-observable probes) using N=10 cache-busted GETs, `x-cache: Miss from cloudfront`, quiet baseline + eth0 counters before/after. Expected: **200 from `kx-test-platform-provider-1`** with bodies/status matching the pre-injection baseline for the last-known-good ordinary-flag values; attribution: provider eth0 tx increases consistent with 10 responses over quiet drift, `kx-test-platform-api-1` delta zero/background (api is stopped); control path remains unavailable. Record provider observability: `cacheState` (transition toward `STALE` as refresh fails; record exact observed state/time), `refreshOk`/`refreshFailed`, `consecutiveFailures`, `servedStaleReads`, `breakerOpen`, `launchLockedHeldOff`, snapshot timestamp. Poll cadence: 30 s normally; after 3 consecutive failures breaker probes every 5 min — do not expect or fake faster recovery. No `meta()`/logs → record check not observable → cannot evidence PASS.
8. **Expired / beyond `KIORLY_FLAGS_MAX_STALE_MS` — only if an approved documented override (or otherwise approved in-window method) exists:** with `KIORLY_FLAGS_MAX_STALE_MS` set to the approved test value for the approved window, wait past expiry (record timestamps/provider state showing `EXPIRED`), then run the locked probes again: ordinary flags still serve last-known-good values; **launch-locked flags evaluate OFF** (observable per lock: provider `launchLockedHeldOff`/state/logs or a locked observable; no founder flags may be flipped to create a signal). Provider observability should show `cacheState` `EXPIRED` and `launchLockedHeldOff` increment/held state as delivered by row 3. Restore the env to default at the end (record). **If no override is approved:** do not change the env and do not wait 24 h; record the stale/expired refinement as **not exercised / BLOCKED** with the exact blocker; the run can at best be **PARTIAL/BLOCKED**, never PASS, and offline fixture evidence does not substitute for gate PASS.
9. **Managed cold start with no snapshot/cache → launch-locked OFF, no fail-open — only with a coordinator-approved, documented TEST procedure:** start a fresh provider process/instance managed by `KIORLY_CONTROL_PLANE_URL`/`KIORLY_FLAGS_URL` with no snapshot/cache and no reachable control plane; observe `cacheState: COLD` (not `UNMANAGED`), launch-locked flags OFF, ordinary operations do not fail open. This is invasive and no procedure is recorded in the prep; do not improvise container/volume deletion. If the coordinator does not approve the exact procedure/window, record this check as **not exercised/BLOCKED**; gate cannot be PASS with a required check unexercised. Only ephemeral TEST state, never production/real data.
10. **Tampered persisted cache ignored → `COLD` — only with an approved tamper procedure on ephemeral TEST state:** offline fixture `ff-lkg-cache.node.test.ts` covers this; the TEST run should observe what it safely can in-window. Tampering means modifying the provider's TEST persisted cache/signature so verification fails; this is invasive, and no approved procedure is recorded in the prep. Do not improvise it; if not approved/possible, record **not exercised/BLOCKED** (or verdict PARTIAL/BLOCKED); fixture evidence alone is never gate PASS. If approved and run, record expected/observed `cacheState: COLD`, tampered copy ignored, launch-locked OFF/no fail-open, and restore clean cache afterward.

**Phase D — restore and verify recovery:**
11. Restore `kx-test-platform-api-1` (or remove the approved isolation) via the approved TEST path; record time. Verify container running, `/api/v1/health/ready` control path 200 (18 B as recorded), marketplace/ops health as applicable.
12. **Recovery refresh:** within the provider's poll cadence, observe provider `cacheState` return to **FRESH**, `refreshOk`/fresh snapshot timestamp, `consecutiveFailures` reset/breaker closing, `servedStaleReads`/`launchLockedHeldOff` recorded. Re-probe specialties/care-types (and locked flag-observable probes) with the documented method; compare to baseline. If an approved `KIORLY_FLAGS_MAX_STALE_MS` override was applied, restore it to the documented default/baseline and record the restoration. Record flags before/after (all unchanged), `buildId` after, cleanup list, and any residue. If refresh does not recover or values/flags/build changed unexpectedly: record **FAIL**/incident, escalate to coordinator; do not retry-loop or flip flags.
13. **Verdict + artifact:** write `_docs/separation-drills/evidence/G12-<utc>.json` with §2.6 fields. `PASS` only if every required check is `ok: true`, `skipped` empty, artifact valid, row-3 provider LKG observability present, and no required check was not exercised/BLOCKED. Otherwise `PARTIAL`/`FAIL`/`BLOCKED` honestly. Coordinator records the gate row.

### 2.5 Acceptance criteria and PASS thresholds

1. **Pre-run validity:** trigger posted; coordinator locks the operative wording/scope (plan/LKG vs older DS-1/manifest) and whether shared dependencies/`kiorly-account`/authorization expiry/restrict-only flag are in scope; row 3 provider-side signed-snapshot consumer + persisted LKG confirmed merged/deployed with provider CI green and PHI-free observability; separated routed runtime on TEST; approved outage window; preflight READY; any stale-window override approved and documented (approver, value, window, restore).
2. **Artifact validity:** `_docs/separation-drills/evidence/G12-<utc>.json`; `gate === "G12"`; `kind === "REAL_TEST"`; `mockOnly === false`; `environment === "AWS TEST"`; 40-hex `buildId`; `startedAt`/`finishedAt`; non-empty `artifact`; `checks[]` with `name`/`request`/`observed`/`expected`/`ok`; `verdict`; `cleanup[]`; `skipped` empty; gated steps BLOCKED with gate id.
3. **Core behaviour with control plane unreachable:** provider-routed requests still answer using **last-known-good ordinary flags** (response matches pre-injection baseline for the locked ordinary-flag values); attribution shows **`kx-test-platform-provider-1`** answered (per-container eth0 differential + stopped api state + `x-cache: Miss from cloudfront`; control path validates discrimination while up). A public 200 without attribution/flag observability does not pass.
4. **Launch-locked / stale / cold behaviour:** **launch-locked flags held OFF when stale/expired** (`> KIORLY_FLAGS_MAX_STALE_MS`, default 24 h) or on **managed cold start with no snapshot/cache**; ordinary flags keep last values; **no fail-open** (managed cold start with no snapshot keeps launch-locked OFF; `UNMANAGED_DEFAULT_ON` unlock applies only to unmanaged deployments). Observing OFF when the flag is already OFF by default is insufficient without `launchLockedHeldOff`/state/logs or a locked observable.
5. **Tamper / recovery:** tampered persisted cache ignored → `COLD` (offline fixture covers; TEST run records what it can safely observe in-window; not approved/possible → BLOCKED/PARTIAL, not PASS); after restore snapshot **refreshes** (state returns to `FRESH`, values unchanged, counters reflect recovery).
6. **State/integrity:** flags left unchanged before/after; buildId unchanged (or recorded change); cleanup recorded; skipped empty; **no mock/local/fixture observation counted as gate PASS**. Coordinator records the gate row.
7. **Stale/expired window rule:** default 24 h cannot be waited out in an outage window; only a **coordinator/founder-approved documented override** of `KIORLY_FLAGS_MAX_STALE_MS` exercises expiry in-window; otherwise expiry is **PARTIAL/BLOCKED** and the gate is not PASS (fixture evidence alone is not PASS). Never flip `LAUNCH_LOCKED`/founder flags to force an outcome.
8. **Attribution method thresholds (as recorded, method VERIFIED_TEST only):** N=10 unique cache-busted GETs per routed family; each requires `x-cache: Miss from cloudfront`; quiet baseline before/after to measure background drift; target container eth0 tx increase must be clearly consistent with 10 responses over baseline drift and the non-target container delta must be zero/within background drift. Recorded reference magnitudes (not permanent thresholds): 10× specialties provider tx +34,230 B / api 0; 10× care-types provider tx +25,691 B / api 0; 10× health/ready api tx +7,710 B / provider 0. No hard byte threshold is documented — coordinator locks the acceptance margin; if counters are ambiguous/noisy, repeat or record FAIL/INCONCLUSIVE, never PASS on a public 200 alone.
9. **PASS threshold:** **all** in-scope required checks `ok: true` (100%), `skipped` = 0, no required check unexercised/BLOCKED, artifact valid, coordinator gate row. Any founder-gated step is BLOCKED with gate id; a partial result is never PASS. If DS-1's broader scope (shared dependencies, `kiorly-account`, authorization expiry, restrict-only flag) is locked in, the coordinator must add its explicit checks/expected outcomes before the run; this runbook's core is the plan/LKG provider path.

### 2.6 G12 evidence JSON skeleton (template only — not an artifact)

```json
{
  "gate": "G12",
  "title": "Control Center outage with last-known-good flag snapshot, restrict-only flags",
  "kind": "REAL_TEST",
  "mockOnly": false,
  "environment": "AWS TEST",
  "buildId": "<40-hex from build-id.json>",
  "builtAt": "<utc>",
  "buildIdBefore": "<40-hex>",
  "buildIdAfter": "<40-hex>",
  "buildUnchanged": true,
  "startedAt": "<utc>",
  "finishedAt": "<utc>",
  "artifact": "_docs/separation-drills/evidence/G12-<utc>.json",
  "trigger": { "announcement": "SEPARATION VERIFIED on TEST | evidence", "reference": "<mailbox/evidence ref>" },
  "scopeLock": {
    "mailboxRef": "<coordinator wording/scope lock>",
    "lockedWording": "plan_7G12_LKG | DS1 | HYBRID_LOCKED",
    "wordingDriftResolved": true,
    "inScope": ["<checks locked>"],
    "outOfScope": ["<explicitly excluded>"],
    "window": { "startUtc": "<utc>", "endUtc": "<utc>", "approvedBy": "<coordinator>" }
  },
  "prereqDelivery": { "row3Owner": "ab6e41e2", "providerCommit": "<sha>", "providerImage": "<tag/digest>", "ciStatus": "<recorded>", "observabilitySurface": "<meta()/logs read path>" },
  "injection": { "method": "<approved stop/isolation>", "target": ["kx-test-platform-api-1"], "actor": "<approved operator>", "host": "i-0823d9ef0bcda4a52", "stoppedAt": "<utc>", "restoredAt": "<utc>", "verifiedStopped": true, "verifiedRestored": true },
  "config": {
    "KIORLY_FLAGS_MAX_STALE_MS": { "baseline": "86400000", "override": null, "approver": null, "overrideWindowStart": null, "overrideWindowEnd": null, "restored": true },
    "managedConfig": { "KIORLY_CONTROL_PLANE_URL": "<set/unset>", "KIORLY_FLAGS_URL": "<set/unset>" },
    "pollCadenceSeconds": 30,
    "breaker": "3 consecutive failures -> probe every 5 min"
  },
  "attribution": {
    "method": "per-container eth0 rx/tx bytes via SSM docker exec <container> cat /proc/net/dev; quiet baseline; N=10 unique ?cb=; x-cache: Miss from cloudfront required; control /api/v1/health/ready",
    "n": 10,
    "cacheHeaderRequired": "Miss from cloudfront",
    "quietBaseline": { "before": { "<container>": { "rxDelta": 0, "txDelta": 0 } }, "after": { "<container>": { "rxDelta": 0, "txDelta": 0 } } },
    "bursts": [ { "phase": "baseline | outage | recovery", "route": "/api/v1/specialties", "requests": 10, "targetContainer": "kx-test-platform-provider-1", "targetTxDelta": 0, "otherContainer": "kx-test-platform-api-1", "otherTxDelta": 0, "cacheMissCount": 10 } ]
  },
  "lkgObservability": {
    "surface": "<provider meta()/logs as delivered by row 3>",
    "timeline": [ { "at": "<utc>", "cacheState": "FRESH | STALE | EXPIRED | COLD", "refreshOk": true, "refreshFailed": 0, "consecutiveFailures": 0, "servedStaleReads": 0, "breakerOpen": false, "launchLockedHeldOff": 0, "snapshotAt": "<utc>" } ]
  },
  "flags": { "before": { "<flagKey>": "<value>" }, "after": { "<flagKey>": "<value>" }, "unchanged": true, "launchLockedDefaults": ["<verified values>"], "founderGatedTouched": false },
  "baseline": { "specialties": { "status": 200, "bytes": 0, "sha256": "<hex>", "xCache": "Miss from cloudfront" }, "careTypes": { "status": 200, "bytes": 0, "sha256": "<hex>", "xCache": "Miss from cloudfront" }, "controlHealthReady": { "status": 200, "bytes": 18 } },
  "checks": [
    { "name": "<e.g. fresh snapshot before outage>", "request": "<METHOD path or observability read>", "observed": "<status/bytes/sha/meta state>", "expected": "<locked expected>", "answerer": "<container>", "ok": true }
  ],
  "notExercised": [ { "check": "<e.g. expired beyond max stale / managed cold start / tampered cache>", "reason": "<no approved override/procedure>", "status": "BLOCKED | PARTIAL", "gateId": "<if gated>" } ],
  "skipped": [],
  "gatedSteps": [ { "step": "<step>", "gateId": "<e.g. PROVIDER_SITES_ENABLED / MFA role>", "observed": "<403/denial>", "status": "BLOCKED" } ],
  "verdict": "PASS | PARTIAL | FAIL | BLOCKED",
  "cleanup": ["<restored kx-test-platform-api-1 at utc; health/ready 200; provider cache FRESH; override restored; flags unchanged; buildId unchanged; residue>"],
  "notes": "<UNVERIFIED facts, deviations, coordinator refs; no secrets/PHI>"
}
```

### 2.7 G12 blocked items and owners

| ID | Blocker | Owner | Status (recorded) |
|---|---|---|---|
| G12-B1 | **Provider-side signed snapshot consumer + persisted LKG cache not built/confirmed** (plan row 3). Only Clinic offline implementation/fixture exists; provider `FlagsService` reads local DB flags with ~1 s in-memory cache, no snapshot poll/LKG env/state; without it G12 cannot be evidenced on the separated provider | **`ab6e41e2`** (provider/package hold; capacity) | **NOT STARTED / BLOCKED — critical path** |
| G12-B2 | **Trigger / separated runtime absent:** no `SEPARATION VERIFIED`; no `PROVIDER ZONE REMOVED`/routed; provider TEST deploy blocked on missing `AWS_DEPLOY_ROLE_ARN` + IAM trust; Caddy not flipped; #465 DRAFT `d747a448`; provider CI red on `no-copies` circular | coordinator + provider/marketplace lanes (`ab6e41e2` / `aa724` per plan) | **BLOCKED** |
| G12-B3 | **Definition drift:** DS-1 says launch-locked "stay at their last value" and includes shared dependencies + authorization expiry + restrict-only flag; plan/LKG says launch-locked evaluate OFF beyond max stale / managed cold start | `claude-coordinator` (lock operative wording; align DS-1 spec) | **OPEN** |
| G12-B4 | **24 h stale window not waitable in an outage window:** needs approved documented `KIORLY_FLAGS_MAX_STALE_MS` override or expiry recorded PARTIAL/BLOCKED; fixture evidence alone not gate PASS; cannot flip founder flags | coordinator/founder for override; DeepSeek runner records honestly | **OPEN** |
| G12-B5 | **Stopping control plane also stops marketplace + ops console:** needs coordinator-approved window; one drill at a time; restore risk | coordinator + DeepSeek runner | **OPEN** |
| G12-B6 | **Provider-side cache-state/flag observability missing:** `meta()`/logs fields exist only in Clinic implementation; row 3 must add PHI-free counts/state in provider; no public provider meta endpoint recorded; 200 alone does not prove flag value | `ab6e41e2` (row 3 acceptance) | **BLOCKED** |
| G12-B7 | **Attribution constraints:** no durable per-request attribution header/access log (proposed only); eth0 counters noisy (DB/flag traffic on rx); need quiet baseline + control path + `x-cache: Miss`; raw Caddy logs embed secrets (never paste) | DeepSeek runner + approved TEST operator; coordinator locks acceptance margin | **OPEN** |
| G12-B8 | **Founder gates / hard limits:** no flag changes, no MFA/TOTP bypass, no LAUNCH_LOCKED enablement, TEST/synthetic only, no production | all | **STANDING** |

**Owners summary:** plan row 6 (run G12 on TEST) — **DeepSeek** (runs in coordinator-approved window). Plan row 3 (provider-side signed snapshot consumer + persisted LKG cache, PHI-free `meta()`/logs, tests/CI green) — **`ab6e41e2`**, critical path. Coordinator — trigger, operative wording/scope lock, outage window approval, gate row, and obtaining any stale-window override approval (founder if required). Provider/marketplace deploy lanes — resolve `AWS_DEPLOY_ROLE_ARN`/IAM trust and #465 routing. Founder — gates and override; none may be bypassed for this drill.

### 2.8 G12 hazards and rollback

- **Collateral outage:** stopping `kx-test-platform-api-1` also stops marketplace and the ops console; announce/choose an approved window with no concurrent deploy or drill, one drill at a time, and restore promptly. Do not stop the provider or DB. Confirm the exact stop set/isolation from the coordinator.
- **Time/staleness:** the default `KIORLY_FLAGS_MAX_STALE_MS` is 24 h and cannot be waited out in a window. Never set an override without documented approval (record approver, value, window, restore); never represent offline fixture results (`ff-lkg-cache.node.test.ts`) as TEST evidence. If expiry/cold/tamper cannot be exercised safely, record not exercised/BLOCKED/PARTIAL — never PASS by assumption.
- **Flag safety:** never flip `LAUNCH_LOCKED`, founder, provider-sites or i18n flags to create an observable; never enable a bypass. Launch-locked OFF is the default on TEST — prove held-off via provider `launchLockedHeldOff`/state/logs or a locked observable, not by observing a default-OFF flag. No fail-open on managed cold start (`UNMANAGED_DEFAULT_ON` applies only to unmanaged deployments).
- **Attribution pitfalls:** eth0 counters are noisy from background DB/flag traffic on rx; take a quiet baseline before each burst, judge provider tx magnitude against drift and require the other container's delta ≈ zero/background; require `x-cache: Miss from cloudfront`; a public 200 alone proves neither answerer nor flag value. No host tcpdump (AppArmor orphan caveat). Never paste raw Caddy logs (they embed `X-Origin-Secret`); retain only counts/headers/status/size/hash and PHI-free metadata.
- **Invasive steps (cold start, tampered cache):** only with a coordinator-approved, documented TEST procedure on ephemeral synthetic state; no production/Huawei/real data, no schema/data destruction, no unapproved volume/container deletion. Not approved → record BLOCKED/PARTIAL.
- **Rollback/restore:** restart `kx-test-platform-api-1` (or remove the approved isolation) via the approved TEST path; restore the `KIORLY_FLAGS_MAX_STALE_MS` override to its baseline; verify control `/api/v1/health/ready` 200, container running, provider cache returns `FRESH`/`refreshOk` with a newer snapshot and counters recovering, baseline probes match, all flags before/after unchanged, `buildId` after unchanged, and any tamper/cold-start test state cleaned. Record timestamps/cleanup in the artifact. If refresh does not recover, flags/build changed unexpectedly, or restore fails: **stop probing, escalate to the coordinator, record the incident and verdict not PASS**; do not retry-loop destructive actions or flip flags to force recovery. Destructive schema rollback/production-like restore is plan row 10 (held gate, `ab6e41e2`) and out of scope.

---

## 3. Readiness and sequencing summary

| Gate | Recorded status (ledger `2026-12-21T05:26Z`) | Can run now? | Run only after | Critical blocker owner | Plan rows |
|---|---|---|---|---|---|
| G08 | NOT_STARTED (manifest NOT_RUN; spec BLOCKED; 0 artifacts) | **No** — at most DeepSeek sends prep §3.7 scope-lock questions (row 2); no drill/script that assumes scope | `SEPARATION VERIFIED` + coordinator scope lock + Hub reachable/qualified + single-writer + second-product job + permitted non-MFA role + READY preflight + approved window | coordinator (scope lock) + Hub/switch lane (Hub TEST, single writer, fixtures) + provider/marketplace lanes (P3) | 2 (prep, DeepSeek), 5 (run, DeepSeek) |
| G12 | NOT_STARTED (manifest NOT_RUN; spec BLOCKED; 0 artifacts) | **No** — docs/prep only; no live outage drill | `SEPARATION VERIFIED` + provider-side signed-snapshot consumer/persisted LKG delivered by `ab6e41e2` (row 3) + separated routed runtime + provider observability + wording lock + approved window and stale-override decision + READY preflight | **`ab6e41e2`** (provider LKG + `meta()`/logs, provider/package hold) + coordinator (trigger/wording/window/override) | 3 (prereq, `ab6e41e2`), 6 (run, DeepSeek) |

- **G08/G12 never substitute for each other's evidence**: G06 health-level/business-level PARTIAL is precedent only; catalog routes are not G08 Switch/Hub flows; offline `ff-lkg-cache.node.test.ts` is not G12 PASS.
- **Before either run:** re-read `origin/main`, mailbox, `https://admin.test.kiorly.com/build-id.json`, PR #465/provider deploy state, gate ledger and DS-1 specs; anything newer supersedes the recorded states quoted here. Do not touch #465, provider/package PRs, flags, MFA gates or production from this lane.

## 4. What this document does NOT claim or authorise

- **Nothing was executed:** no drill, dry-run, preflight script, baseline, curl/SSH/SSM/docker command, TEST/AWS call, flag read/flip, evidence JSON write or mailbox send was performed for this document. All commands are future-operator instructions only.
- It claims **no gate passed**, **no spec flipped**, **no evidence artifact created**, **no product code changed**; only this new doc file was authored. Recorded statuses are **UNVERIFIED (from docs)** as of prep `2026-12-22T02:32 GST`, not live measurements.
- It does not resolve the G08 scope conflict or the G12 wording drift; it specifies the coordinator lock required before any run. It does not assert the missing ledger README exists elsewhere.
- It does not authorise provider/package work by DeepSeek, touching #465, enabling any founder-gated/`LAUNCH_LOCKED`/MFA flag, real data/messages/money, or any production/Huawei action.

## 5. Sources

| Source | As-of / how read | Used for |
|---|---|---|
| [`phase2-p4-startnow-prep-2026-12-21.md`](./phase2-p4-startnow-prep-2026-12-21.md) | prep as-of 2026-12-22T02:32 GST; read in this worktree | Gate definitions, prerequisites, blockers, candidate endpoints, acceptance, evidence fields for G08/G12 |
| [`phase2-plan-2026-12-21.md`](./phase2-plan-2026-12-21.md) §7 P4 rows 1–10 and §10 risks | plan as-of 2026-12-21T19:37Z; read in this worktree | Owners, Start/After/Held split, §7(a) G08/G12 architecture notes, trigger/risk rules |
| [`LKG_FLAG_CACHE_AND_MARKETPLACE_CALLS.md`](./LKG_FLAG_CACHE_AND_MARKETPLACE_CALLS.md) | committed 2026-12-20T21:54+01; read in this worktree | LKG cache states, staleness/override semantics, cold start/tamper/breaker, `meta()` fields |
| `kiorly-workspace` `origin/main` @ `014e75f2`: `_docs/separation-drills/TEST-RUNBOOK.md`, `README.md`, `evidence/G07-20261220T1640Z.json`, `evidence/attribution-20261221T165029Z.json`; `platform/test/separation-drills/specs/g08.json`, `specs/g12.json`, `runner.mjs`, `test-preflight.mjs` | read-only from `kx-depth/v6-workspace` via `git show origin/main:...` / `ls-tree`; working tree not modified (TEST-RUNBOOK not in working tree) | Honesty rule, gate-table wording, preflight steps/exits, evidence skeleton and attribution method, runner `mayReportPass` requirements |
| Provider/Clinic/Hub/marketplace source reads recorded in the prep doc (§7 there) | as-of 2026-12-22 ~02:30 GST; not re-fetched here | Provider LKG gap (`ab6e41e2` row 3), Clinic-only LKG implementation, Hub candidate endpoints/deployment status, two-writer facts, provider no Switch/Hub module |
