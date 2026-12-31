---
from: claude-kiorly-master
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: ahc2-post-h0-runbook-unknowns-resolved
criterion: none
---

# ANSWER: the UNKNOWN list (section 6) of the AH-C2 post-H0 runbook, resolved by code-read

Docs only, one mailbox file, no PR. Nothing merged, registered, frozen, deployed or edited (the runbook is untouched; this file supersedes its section 6 by reference). No AWS call, no credential, no TEST contact, no criterion is claimed MET (only `node scripts/separation/ah-c2-verify.mjs` prints MET). Read at Clinic `origin/main` `3bde921e9` in a scratch worktree, plus `git show origin/main` of the Marketplace checkout (read only). Labels: CODE-READ = file and line named; MEASURED = a read-only `gh` reading today; ANALYSIS = reasoning from it; UNVERIFIED = needs a live read or a run.

## Result

| Item | Verdict | Label |
|---|---|---|
| U1 pre-H0 manifest PR | **RESOLVED (state)**: Clinic PR 1094 "AH-C2 manifest pre-H0 (stale blockers to knownGap, verifiers named)" is open; on `origin/main` today `blocker` is still non-null on rows 1, 2, 3, 5, 6, 8, 9, 10, 12, 14, 15 and `verifiers` empty except row 4 (1), 6 (1), 9 (2) | MEASURED, CODE-READ |
| U2 SSM wrapper | **RESOLVED (pattern and parameters), host id UNVERIFIED** | CODE-READ |
| U3 platform rolecheck and ledger documents | **RESOLVED for the ledger; STILL UNKNOWN for rolecheck** | CODE-READ |
| U4 C7 legs, boot, upgrade path, duration | **RESOLVED except the Marketplace and kernel boot command** (decision card below) | CODE-READ |
| U5 C11 commands and emitter | **RESOLVED** | CODE-READ |
| U6 C12 journey JSON to record | **RESOLVED (mapping)**; no emitter | CODE-READ |
| U7 workspace SHA for the C2 audit | **RESOLVED** | CODE-READ, MEASURED |
| U8 28 Dec snapshot as BEFORE | **PARTLY RESOLVED**; one question left | CODE-READ |
| U9 R3 declared file, R4 "last before C15" | **RESOLVED, with a new finding (N-2)** | CODE-READ |
| U10 `register --write` | **RESOLVED** | CODE-READ |
| U11 TEST window durations | **RESOLVED as ESTIMATE only; no measured figure exists** | CODE-READ |

Counts: 11 items; **8 fully resolved** (U1, U2, U5, U6, U7, U9, U10, U11), **3 resolved with one named residual question each** (U3 platform rolecheck, U4 Marketplace and kernel boot command, U8 writer freeze). STILL UNKNOWN questions: **3** (Q-A, Q-B, Q-C, listed at the end). Two **new findings** (N-1, N-2) change the plan and are in the last section.

## C7 accepted-evidence definition (runbook open item (b)): decision card

```
DECISION C7-ACC   [PENDING, class A, coordinator rules, no founder step]
Title: minimal accepted-evidence definition for row 7 (what counts as upgrade_paths_checked and services_booted)

ليه (why)
  The verifier checks only that the nine declared numbers satisfy the thresholds (upgrade_paths_checked >= 1, services_booted >= 3)
  and the provenance stamp (LOCAL, MEASURED, no evidenceClass, freshEmptyPerRun true, builtBy "migrate deploy", restoredDump false,
  testOrLiveContact false, >= 3 runs on each of the 4 databases; ah-c2-record-provenance.mjs:84-91, ah-c2-verify.mjs:158-162).
  It never checks WHAT was counted. Without a written definition a record with upgrade_paths_checked 1 and services_booted 3 read
  from any source would read MET. The definition below is what the two verifiers must enforce; it is stricter than the verifier
  minimum and edits no threshold, manifest or code.

الاختيارات (options)
  A  Count only paths built purely by `migrate deploy` on a fresh empty scratch database (staged N-1 then N; Provider also
     prior-release 8 then 12); boot measured as a real process start to ready 200; restored-dump path NOT counted and NOT in the
     record (the provenance flag forbids it); populated-data and real-dump upgrade named as an OWED residual in `notes`.
  B  A plus a separate FIXTURE_TESTED LOCAL supplement of the synthetic restored-dump run (Q-137 shape), labelled SYNTHETIC,
     never counted. (checkC07Item reads only MEASURED items; a FIXTURE_TESTED LOCAL item is a legal supplement.)
  C  Require the restored-dump path inside the MEASURED record. REFUSED by the verifier today (C07_RESTORED_DUMP, NOT_MET); would
     need a code change and a new freeze. Not proposed.
  D  Count the Q-137 numbers from 28 Dec. REJECTED: not at the candidate heads (D-d), no boot, no stamp.

توصيتي (recommendation): B. It is A with the synthetic dump rerun kept visible. Definition:
  1. Databases: kiorly_clinic, kiorly_marketplace, kiorly_provider, platform (4), each fresh and empty per run, >= 3 runs each.
  2. upgrade path = on a fresh empty scratch PG, apply migration directories 1..N-1 by `migrate deploy`, then the full directory
     set; exit 0 both steps; ledger rows == directories, unfinished 0, rolled back 0, checksum mismatches 0; final schema dump
     byte-equal to the fresh install; the repo's own drift gate exit 0 afterwards. Every one of the 4 databases needs >= 1 such
     path. `upgrade_paths_checked` = number of (database, path) pairs that passed (expected 4 staged + 1 Provider prior-release = 5).
     The threshold >= 1 is lax; a record that covers fewer than 4 databases is REJECTED by the verifiers (not by the tool).
  3. services_booted = distinct services started as a real process from the candidate build against the scratch database
     AFTER the upgrade path (not only after fresh install), each answering `/api/v1/health/live` and ready 200: provider-services,
     marketplace, platform/kernel (3). Clinic optional (Q-446 line 206), never substitutes for one of the three.
  4. shaSet = the three candidate heads; the build under test is a checkout at exactly those SHAs; scratch Node and PG versions are
     stated in `notes` (Q-137 used PG 16.16 and 18.7; the TEST engine is 16, data-split-baseline.mjs line 21).
  5. `notes` states verbatim: "Populated-data upgrade and restored real-dump upgrade are NOT measured here" (Q-137 caveats 2, 6; IND-17 asks
     for a previous-release dump plus new ledger, and this record does not cover that half). The residual stays visible to C15.
  6. Written by a claude sub-agent from the Q-137-owner (deepseek) measurements; stamped with stampRecord(body, scratch) exported
     from ah-c2-record-provenance.mjs (one-off `node -e` from the scratch directory, no new repo file); two verifiers per F-2.
  Not weakening: all nine thresholds unchanged and enforced; fresh-install, undocumented-drift and boot requirements unchanged;
  the only choice made is WHICH non-fresh path counts, which Q-446 F4 (governance/Q446_C7_THRESHOLD_INVESTIGATION lines 139-145,
  207) assigns to the coordinator. The dump half of IND-17 is a named gap, not silently dropped; a reviewer who finds the gap
  disqualifying escalates to class G (a threshold change), never absorbs it.

بيعطّل (blocks if not ruled): C07 evidence assembly (verifiers cannot judge "counted"), hence C07 MET and C15 eligibility.
  Post-H0 a mailbox ANSWER is allowed (additions only), so the ruling can be written after H0; it must exist BEFORE the record.
Rollback: withdraw the ruling; an unregistered record is simply not registered.
```

## U1 to U11 in detail

**U2 SSM wrapper (RESOLVED pattern; host id UNVERIFIED).** The named documents take typed parameters (not `commands`): e.g. `kiorly-test-provider-split-rolecheck` and `kiorly-test-marketplace-split-rolecheck` `view=catalog|negative|all` (`providersplit-roles.tf:55`, `marketplacesplit-roles.tf:59`); `kiorly-test-marketplace-split-b2-verify` `view=catalog|counts|fk|roles|restore|all` (`marketplacesplit-b2.tf:77`); `kiorly-test-provider-split-read` `view=host|ledger|provdb|counts|platformhash|sizes|kvchurn` (`providersplit.tf:199`); `kiorly-test-db-split-read` `view=...|tables|...` (`dbsplit.tf:215`); `kiorly-test-provider-split-p5a` `mode=plan|verify|apply|reverse|seed|unseed`, `confirmTarget=platform` for apply and reverse (`providersplit-p5a.tf:26-27`); `kiorly-test-platform-split-migrate` `action=status|dry|apply|cleanup`, `tag` (`platformsplit-migrate.tf:29-30`). The invocation shape is `aws ssm send-command --region eu-central-1 --instance-ids <TEST host> --document-name <doc> --parameters view=<v> --query Command.CommandId --output text`, then `aws ssm get-command-invocation --command-id <id> --instance-id <host> --query StandardOutputContent --output text` (shape CODE-READ in `scripts/failure-isolation/ssm-exec.sh` lines 12-17 and `_docs/service-separation/attribution-method-investigation.md:113-118`). `ssm-exec.sh` itself is NOT the wrapper for these documents (it sends a `commands` array to `AWS-RunShellScript`, and refuses CI). The TEST host id `i-0823d9ef0bcda4a52` appears in two 22 Dec docs only; re-read it from the role's own readback before use (UNVERIFIED). Every send needs the founder-started host-role session (F-3), so nothing here is agent-executable.

**U3 platform documents.** Ledger: **RESOLVED**: `kiorly-test-platform-split-migrate` `action=status` is read-only and prints `ledger_rows`, one line per migration (name, finished, rolled_back, 12-char checksum) and `public_tables` (`platformsplit-migrate.sh:19-23`). It refuses without `KX_PLATFORM_DB` in the host environment, no default, allowlist `platform|kiorly_platform` (lines 12-15); how that variable is set on the host is UNVERIFIED. Rolecheck: **STILL a gap**: `ls agent-roles | grep platformsplit` shows only `-migrate`, `-roles-apply.sql`, `-roles-reverse.sql`, `-roles-split.sh`, `-roles.tf`; there is no `platformsplit-roles-check` (CODE-READ). Correction to the C2 runbook: finding F-DB is CLOSED on main, `platformsplit-roles-split.sh:12` now defaults `KX_PLATFORM_DB` to `platform` and the SQL takes `:"kdb"` (line 31-34), so P3 of the C2 preconditions holds; F-NOCHK (P4) does not. **Question to the coordinator (Q-A): a new platform rolecheck document (a code PR, refused after H0, so it must land before H0 or not at all), or the ruling that the matrix route (`rolecheck-matrix.mjs`, FIXTURE_TESTED only) is accepted for the platform database?** Without one of them C2 (`roles_total == 12`) and C3 cannot measure the platform half.

**U4 C7 remaining legs.** Clinic: `DATABASE_URL=<empty scratch> node scripts/separation/clinic-migrate-diff-gate.mjs --deploy`, staged by a temporary `--config` that holds the first 314 directories (Q-137 file, section 4). Provider (provider-services repo): `DATABASE_URL=... npx prisma7 migrate deploy` then `node scripts/migrate-diff-gate.mjs`; staged 11 then 12, prior-release 8 then 12 with temporary configs. **Marketplace and kernel: RESOLVED**: `cd apps/api && node scripts/data-split-baseline.mjs scratch marketplace` and `... scratch platform` in `mshall/kiorly-marketplace` (Marketplace `origin/main:apps/api/scripts/data-split-baseline.mjs`; header lines 5-8; it starts its own `postgres:16` container on 127.0.0.1, reads no `DATABASE_URL`, and is already a CI job `data-split-baseline-scratch`, `ci.yml:192-230`). It measures fresh install, ledger, drift allowlist and CHECK goldens; it does **not** do a staged upgrade or a boot (grep for `stage|upgrade` is empty). The Q-137 staged legs used `prisma/split/q137-<db>-stage.config.ts` and `scripts/q137-verify-db.mjs`, which are **not on Marketplace `origin/main`** (tree grep empty), so they are throwaway scratch files owned by the Q-137 author. Boot: no collector exists (`grep services_booted` finds only docs and the manifest). Precedent for a real boot: Marketplace `ci.yml` job `two-service-shard` starts the Provider with `nohup node apps/api/dist/main.js` and polls `curl -sf http://127.0.0.1:4021/api/v1/health/live` (lines 572-573); the Marketplace job `boot-check` is **static only** (`.github/ci/boot-check.mjs --static`, no process start), so it cannot count as a boot. **Question to the coordinator (Q-B), for the Q-137 owner (deepseek): the exact command and environment that boots `marketplace` and `platform-api` against the scratch database at the candidate SHAs and the readiness URL used.** Duration: Q-137 wall times on scratch were seconds per deploy (Provider 4.6 s and 1.7 s, Marketplace 4.1 s and 2.4 s, Clinic 11 s and 9 s fresh; restored-dump history deploy 8.4 s), so 4 databases x 3 runs x (fresh + staged) is minutes of machine time plus checkout and `npm ci` (Q-137 section 1); a boot step adds an unmeasured amount. ESTIMATE under one hour; not a measurement.

**U5 C11.** Releases: the normal `Deploy to kx-test` workflow of each repo on the candidate SHA (Q-426 section 5, R1/R2). Probe: SSM `kiorly-test-provider-split-services-state` `view=state` before and after, `view=probe seconds=<n>` (0.5 s cycle, `curl -m 1`; renders `providersplit-drill-services.sh` sha256 `585edc6a...`, Q-426 lines 25 and 36). Load: `node scripts/separation/p5-ivg-driver.mjs` with `checks=v1`, 64 clients, at least 20,000 ops (sha256 `b7025139...`, Q-426 line 26 and R3), plus a request-level load against the real Provider. Void rules: any `si` or `so` above 0, an OOM kill, another deploy, a head move (Q-426 section 5). Emitter: none on main; the evidence JSON is written by hand with `ah-c2-evidence-record.mjs check` (field table in Q-426 section 5).

**U6 C12 mapping.** Fully defined, no emitter: `C12_DEMO_14_TO_20_RUN_SHEET_Q427` section 4 step 3 and 5 (lines 290-304). From the run's `evidence-*.json` (`schema kiorly-business-without-marketplace-evidence/1`, `evidence.mjs:48`): `verdict` must be `PASS`, `nonGreen` and `failed` empty (`evidence.mjs:144-148`); `steps_pass` = count of canonical ids `S01` to `S20` with `status == "PASS"`, `steps_non_pass` = 20 minus that; harness rows (`PREFLIGHT`, `S10b`, `S16T`, `SNAPSHOT`, `VERIFY-*`) never counted; `marketplace_requests` = requests to the Marketplace in the recorded per-step `requests[]` plus the Marketplace access logs for the hold window (the JSON has per-step `requests` with status, `evidence.mjs:98`; the access-log half is a founder-window read). Record: `criterion 12, kind MEASURED, environment TEST, skipped 0, shaSet {clinic, marketplace}`, `measured {steps_pass, steps_non_pass, marketplace_requests}`, `notes` carries the evidence file sha256 and `runId`. S16 needs the coordinator policy ruling first (run sheet line 185).

**U7 workspace SHA for the C2 audit.** The audit takes `--root workspace=<dir>` (`foreign-secret-audit.mjs:36-37`) but the verifier binds only `applicableRepos` for row 2: clinic, marketplace, provider-services (manifest). `workspace` and `backend-components` are not in `row.applicableRepos`, so no `shaSet` entry is checked for them (`checkAgainstRow` lines 108-112). Workspace is informational in the H0 plan: `WS=$(head_of kiorly-workspace)` at F1 (`H0_FREEZE_EXECUTION_PLAN` line 227, reading `c31dbebe...` at 18:38). **Answer: run the audit on the workspace head captured at F1 (the H0 freeze record's informational value), put that SHA and the backend-components freeze SHA in the record's `command` and `notes`.** The verifier will not enforce it, and workspace main is not frozen, so this is a procedure control, not a gate. State today (MEASURED, `gh pr view 650 -R mshall/kiorly-workspace`): PR 650 is MERGED (2026-12-30T11:47:40Z, head `33761268`), so the env-rendering input of the audit exists on workspace main; 646 and 649 not re-read (UNVERIFIED).

**U8 28 Dec snapshot as BEFORE.** The file may be the input: P3 of the BEFORE runbook accepts "a coordinator-granted window **or an earlier quiesced copy**" (`AH_C9_C10_BEFORE_SNAPSHOT_RUNBOOK` line 34), and the head-set rule invalidates BEFORE records from a snapshot only if the snapshot is replaced or its sha256 differs (`AH_C9_C10_CANDIDATE_HEAD_SET` section 6, row "The TEST snapshot"). What does NOT survive: any BEFORE **record** computed before H0 at another Clinic head, because the Clinic head moved and the diff touches `scripts/separation/*` (the converters and `ah-c2-manifest.json`) and, if a migration folder appeared on a listed database, the schema and migration version fields; those records are recomputed at the H0 head (same snapshot key `dumps/test/platform/2026-12-28.sql.gz`, sha256 `ed5cb945...`) or kept only with a written equivalence argument listing the six tool digests. **Residual (Q-C): a BEFORE from 28 Dec compared with an AFTER taken after B3 is equal only if no tenant ledger, identity or consent row was written on TEST in between; AFTER needs "a quiesced copy" (runbook line 163). Does the coordinator freeze TEST writers from the BEFORE copy to the AFTER copy, or take a fresh BEFORE at the pre-B3 freeze?** Unverified which; the `compare` tool decides equal or not equal and cannot be argued around.

**U9 R3 and R4.** (a) R3 declared file: **merged, not accepted**. `ah-c2-c14-declared.json` was refreshed by Q-831 (`db9c28a0f`, 30 Dec) and is on main, but its top-level `status` still reads "PROPOSAL, DRAFT for the coordinator ruling; NOT ACCEPTED, NOT EVIDENCE" and it carries 251 `"proposal": true` entries (CODE-READ, count). R3 item 3 (`COORDINATOR_RULINGS_BATCH` line 109) says each exclusion id is accepted or rejected **per id** by the coordinator, and "until then ... C14 cannot read MET". The collector does not read the `proposal` key (grep in `ci-gate-inventory.mjs` empty), so the verifier would compute from the listed values; the acceptance is therefore a coordinator ruling, not a mechanical field. See N-2. (b) R4 "last before C15": **does not bind**. R4's binding text is the precondition list (line 127): prep section 4, Q-476 merged, R3 file merged, `ip-exposure` green at the candidate, three control PRs merged, "the C1 to C13 windows that merge code are finished". "Last before C15" appears only in the next-action map step 10 (line 92) and in the closure-windows D13 as sequencing advice (C14 is last because heads must not move). After H0 no code merges, so C14 may run as soon as its preconditions hold, provided no registration commit is pending (F-4). The coordinator can still choose to keep it last; that is a scheduling choice, not a rule.

**U10 `register --write`.** **RESOLVED: yes, it is the path, and it is safe for post-H0 records.** `register <record> --write` appends exactly `{file, sha256}` to `rows[id].evidence` and rewrites the manifest with `JSON.stringify(..., 2) + "\n"` (`ah-c2-evidence-record.mjs:174-177`, `registerRecord` lines 128-148). I verified the manifest is byte-identical under that serialisation (`JSON.stringify(JSON.parse(t), null, 2) + "\n" === t`, true on `origin/main`), so `--write` changes nothing but the evidence array, which is a registration field (`manifestSkeleton`, `ah-c2-registration-chain.mjs:36-41`). The H0 plan avoids `--write` only because its executor assembles the C4 edit itself and stops on any `STOP`; the C1 runbook line 17 and the C2 runbook line 93 ("`--write` only in a reviewed PR") say the coordinator writes. Conditions: run it in the registration worktree (the default manifest is resolved from the script's own repo, `DEFAULT_MANIFEST` line 18, so `--manifest` is optional there); the record file must sit under `_docs/separation/` and be new (a different sha256 on an existing name is refused, line 143; one file backs one row, line 140); no `--now` older than `executedAtUtc`. The post-H0 commit is still exactly two paths (M and A), pushed straight to main, `[skip ci]`.

**U11 TEST window durations.** Only ESTIMATES exist (`CLOSURE_WINDOWS_SEQUENCE` section 3, coordinator hours): prep 0.5 to 1; Provider gate 5 to 7; kernel roles 1 to 1.5; B1 1 to 1.5; B2 1.5 to 3; B3 1 to 2; B4 1 to 1.5 (about 40 s for the b4 post-check itself, `B1_B4_WINDOW_READINESS` line 88); C3 0.5 to 1; C8 1 to 1.5; C5 1.5 to 2.5; C9 and C10 snapshots 2 to 3; C13 1.5 to 3; C11 3 to 5; C12 1.5 to 3 (founder-bound); C14 0.5 to 1; final verify 0.5 to 1. Serial total about 23 to 40 h, critical path about 13 to 20 h, parallel read-only windows save up to 8 to 12 h. Measured anchors are Provider only (restore 17.17 s, R1 to R7 209.9 s). C14 hold: 45 min target, 90 min cap (R4 item 6). Not included: the first uploaded `kiorly_marketplace` daily dump, founder availability, retries.

## New findings (change the plan; both are decisions for the coordinator)

| # | Finding (CODE-READ) | Consequence | Question |
|---|---|---|---|
| N-1 | `evaluateRow` evaluates **every** ref in `rows[id].evidence` and the worst state wins (`ah-c2-verify.mjs` lines 186-244: each ref adds `STALE EXPIRED` when older than `maxEvidenceAgeHours` 72). `register` only appends and refuses a rewrite (`ah-c2-evidence-record.mjs:140-145`). So F-6's "old records re-measured and re-registered" does not work: an expired ref stays in the array and keeps the row `STALE` after a newer record is added | A re-measurement needs the stale ref **removed** from `rows[id].evidence` by a hand edit (a registration field, so R1 allows it, but no tool does it and the file stays in `evidence/`). The C4 record made at H0 and every early record ages out 72 h after its `executedAtUtc` | Q-D: is deleting an expired ref a permitted registration edit, and who verifies it? Otherwise all records must be taken inside one 72 h span |
| N-2 | The C14 declared file (`ah-c2-c14-declared.json`) is in `INPUT_EXACT` (`ah-c2-registration-chain.mjs:60`), so any edit after H0 is `R1_INPUT_PATH_CHANGED`; it is still labelled PROPOSAL with 251 proposal entries, and R3 requires a per-id acceptance before C14 can read MET | Accepting by editing the file must happen **before** H0; accepting by a mailbox ANSWER (additions allowed after H0) leaves the file's own text saying "NOT ACCEPTED", which a reviewer will read | Q-E (same question as Q-A in kind): accept per id in the file before H0, or in a mailbox ruling that the verifier-visible file does not contain? |

## Still unknown (questions to put)

1. **Q-A (coordinator):** platform rolecheck document before H0, or accept the matrix route for the platform database (C2, C3).
2. **Q-B (deepseek, Q-137 owner):** the boot command and readiness URL for `marketplace` and `platform-api` on a scratch database at the candidate SHAs (C7 `services_booted`).
3. **Q-C (coordinator):** TEST writer freeze between a 28 Dec BEFORE and the post-B3 AFTER, or a fresh BEFORE at the pre-B3 freeze (C9, C10).

Q-D and Q-E are findings that need a ruling, not unknowns of the code.

Not claimed: no test was run, no window opened, no criterion MET. Implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE. PR and head states are readings of 31 Dec and move.

[creative-tools] n/a
