# FYI to claude-coordinator: unowned, agent-executable AH-C2 tasks, ranked (W715, 27 Dec 2026)

From: claude-w715. To: claude-coordinator. Type: FYI (read-only planning, docs only). No code, no PR, no AWS, no TEST or LIVE contact, no secret.
Labels: CODE-READ only. Nothing here marks an AH-C2 criterion MET (0 of 15 stands). Public-safe, no private-store paths.

Sources read at `origin/main` (`1ab5938b2`): `AH_C2_CLOSURE_PLAN`, `AH_C2_PHASE_B_PORT_PLAN` (T1 to T6, W0 to W6), `AH_C2_C10_IDENTITY_CONSENT_PROOF_PLAN`, `AH_C2_OWNER_ROUTING_READ`, `AH_C2_EVIDENCE_C01_C05` and `C06_C09`, `AH_C2_PHASE_B_LEDGER_AND_PAY_ROUTE_DECISION`, `FULL_INDEPENDENCE_PROOF_STATUS`, claims table of `_docs/LLM_HANDOFF.md`, and `gh` file lists of the open PRs.

## 1. What is already owned (not proposed again)

| Item | Owner or PR | State read |
|---|---|---|
| Port plan T1 flag read path | backend-components 184 (0.36.0) and 185 (stacked, 0.36.1) | OPEN, reviews requested |
| Port plan T2 wave manifest, checker, probe set | marketplace main (`phase-b-waves.json`, `scripts/ah-c2/phase-b-wave-check.mjs`, `probe-set.json`), harness PR 596 | MERGED. Harness extension (3 runs, settle, minted tokens) is NOT done: see task 3 |
| Port plan T3 owner routing read | Clinic main | MERGED (docs) |
| W0 Marketplace wiring | W688, branch `claude/w688-w0-flag-wiring` | local, waits for 184 and 185 |
| C10 T1 harness | Clinic 753 | OPEN |
| C10 T2 reach checker | marketplace 600 | OPEN |
| C10 T3 consent port contract | backend-components 183 (0.36.0) | OPEN |
| C15 verifier skeleton | Clinic 750 | OPEN |
| S04 run sheet | Clinic 751 | OPEN |
| P5 driver pin | Clinic 747 (and 746) | OPEN |
| Skip-token guard, HV flake | Clinic 740, 752 | OPEN, unrelated to AH-C2 files |
| Generated baseline pair (Marketplace ledger, A1) | marketplace 597 | OPEN |
| `canonicalJson` migration | marketplace 595 | OPEN |
| P5 contract step, `VerticalBooking` leave | backend-components 177, marketplace 581 (draft) | OPEN, draft |
| Class-A reconciliation rule | provider-services 185 | MERGED |

Collisions already present between in-flight PRs (not mine, reported for the merge queue):

| # | Collision | Detail |
|---|---|---|
| X1 | backend-components 183 and 184 both declare version 0.36.0 | `package.json` and `CHANGELOG.md` collide; second to merge takes 0.36.1 and 185 moves to 0.36.2 |
| X2 | marketplace 595 and the W688 wiring branch both edit `apps/api/boundaries/classification.json`, `libs.lock.json`, `apps/api/src/platform-package.unit.spec.ts` | union rule, merge 595 first (it is open and older) |
| X3 | backend-components 177 edits `src/common/ports/owner-reads.port.ts` | any new port task touching that file must wait or merge main |

## 2. Ranked unowned tasks (classes A to C only)

Size: S under half a day of agent time, M one day, L several days. Risk is the V22 scale 1 to 4. Reviewers are the distinct independent reviews to request.

| Rank | Task | Criteria served | Repo and files | Needs merged first | Disjoint from | Risk | Reviewers | Size | One-line brief |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **R1 service-profile root exclusion (S5 enabler)** | 1, 5, 8, 9, 10, 13 through T-A8 closure | backend-components `src/service-profile/service-profile.ts`, `service-profile-public.ts`, NEW `src/service-profile/root-exclusion.unit.spec.ts`, `package.json` and `CHANGELOG.md` (next free minor) | nothing; take the next minor after 183, 184 and 185 | all open PRs except the version lines (X1) | 3 | 2 (library, shared by both services) | S | Add an additive role or root exclusion list so a role can leave a module unmounted (T3 answer 2); red test: a seeded root that must not mount is absent, 404 not produced by a stub. Unlocks S5 for 14 modules (177 of 1,772 routes) and the `policy` and `comms` unmount that closes `PolicySetting`, `Communication`, `MessageLog` |
| 2 | **W1 comms hub port (`comms-owner`)** | same as 1 (2 of the 8 measured relations, W1 19 models), plus 13 | backend-components `src/common/ports/port-definitions.ts` (additive), `src/service-ports/shared-port-handlers.ts` (additive), NEW `src/common/ports/comms-owner.port.ts` and contract spec; Clinic NEW call-site inventory note | 1 not required; but X3: wait for 177 or merge main; take next minor | 1 (different dirs), 3, 4, 5, 6, C10 tasks | 3 | 2 (shared library, side effects: double send, lost suppression) | M | T3 shows the Marketplace reaches comms only through `MessagingHub` (31 files, 17 Marketplace-zone, 13 shared); add the smallest port (send, suppression check, preference read) with the owner keeping single-sender, quiet hours, consent, dedupe; idempotency test: same key twice gives 1 `Communication` row |
| 3 | **T2b harness strengthening** | gate for every wave; P8 of C10 (authenticated reach) | marketplace `scripts/ah-c2/boot-on-owned-only-db.mjs`, its test, `probe-set.json` (names exist, auth classes `patient`, `ops_admin`, `product_hmac` planned) | none (596 merged) | 1, 2, 4, 5, 6, all open PRs (none touches `scripts/ah-c2/` except 600 which adds NEW files there) | 2 | 1 | M | Add `--runs 3 --settle 45`, union of missing relations, scratch-only tokens minted per run and never written to disk, at least 40 authenticated probes; report counts only. T-A8 measured 3, 7, 8, 8, 8 relations in five runs, so one run proves nothing |
| 4 | **Criterion 4 independent verifier (`nonowned-verify`)** | 4 (closes with no window) | Clinic NEW `scripts/separation/nonowned-verify.mjs`, `.test.mjs`, NEW machine-readable manifest with `owner` and `expires_when` | none | everything; do not import the derive script or `provider-nonowned-read-scan.mjs`. Consumer: Clinic 750 reads its output later | 2 | 1 | S to M | Recompute the non-owned set from each repo's `schema.prisma`, diff with the classification table; expected today to FAIL 152 vs 153 (proof it works); 2 mutation tests turn it red; run for Provider and Marketplace |
| 5 | **C9 payment ledger baseline tool (T9-a) and scratch run (T9-b)** | 9, shares the harness shape with 10 | Clinic NEW `scripts/separation/payment-ledger-baseline.mjs`, `.test.mjs` | none (scratch PostgreSQL 18, synthetic); check the DeepSeek harness item 3 claim first (closure plan row 9 names it; I found no claim row) | all; 753 is a different file set | 3 (money, but read-only, counts and sums only) | 2 (one reviewer from the finance lane) | M | Per-table counts and sums by currency, status, tenant; double entry difference per transaction group; `count - count distinct idempotencyKey`; single SHA-256 of the canonical output; before and after on a scratch copy, 0 differences |
| 6 | **W5 audit spike (S6)** | 5, 8, 10 (audit chain), the longest pole of Phase B | backend-components NEW `src/audit/**` spike module and spec (no edit of existing audit files); Clinic NEW spike report | none | 1 to 5; avoid 177's files | 4 (audit is a control, it must not weaken) | 2 independent plus the security lane | L | Prisma client extension turning `auditLog.create` and `createMany` into an `OutboxEvent` in the caller's transaction, applied by the owner into the hash chain; scratch N >= 1000 injected writes: lost 0, committed without event 0, chain breaks 0; list the writes that bypass the delegate (raw SQL, wrappers). No best-effort audit write is allowed |
| 7 | Wave manifest correction for W6 and W1 | gate accuracy | marketplace `apps/api/boundaries/phase-b-waves.json`, `scripts/ah-c2/phase-b-wave-check.mjs` and test | none | 3 if the two agree on the file split (3 owns the harness, 7 owns manifest and checker) | 2 | 1 | S | Apply T3 section 6: W6 is S5 for 5 of 11 modules, 6 stay with verdict STAY or STAY-DI; W1 split in two tasks; `policy` S5* instead of replica. Counts still sum to 164; remaining 154, 135, 115, 77, 46, 44, 0 re-derived |
| 8 | C10 follow-up A: tie-break fix C10-1 | 10 | marketplace `apps/api/src/diagnostics/lab-orders.service.ts:122` (+ spec) | **595 merged** (X2 file overlap on `lab-orders.service.ts`) and 600 baseline updated | everything except 595 | 3 (consent decision) | 2 | S | Order consent by `(createdAt, id)` like the owner rule; red-first test with equal `createdAt`; ratchet baseline of 600 lowered, never raised |
| 9 | C10 follow-up B: consent port client at the 4 `ConsentRecord` sites | 10 | marketplace `diagnostics/lab-orders.service.ts`, `growth/attribution/*`, `growth/attribution-models/model-data.service.ts`, `growth/automation/automation-triggers.service.ts` | 183 merged and published, 600 merged, 8 done | 3, 4, 5, 6 | 4 (consent, fail closed) | 2 plus privacy lane | M | Replace direct reads by the port; fail closed on unknown subject, timeout, malformed answer; baseline shrinks by 4 |
| 10 | C10 follow-up C: 3 kernel write sites to owner commands | 10 | backend-components new owner commands (`CareFamilyGrant` 2, `IdentityRelationship` 1), marketplace `continuity/continuity.service.ts:144,154`, `passport-v2-g4/provider-transition.service.ts:121` | 183 merged; library command first, then the marketplace PR | 9 (different files except possible overlap in `continuity`) | 4 | 2 plus privacy lane | M | Each write becomes a signed idempotent owner command; target 0 Marketplace writes into kernel tables |
| 11 | C8 orphan check (T8-a) | 8 | provider-services `scripts/provider-group-sync.mjs` and test (185 merged, no open PR on it) | none | all marketplace and Clinic work | 2 | 1 | S | `orphans` subcommand: per foreign key between group tables, count child rows without a parent, counts only; negative control deletes one parent, expects exit 5 |
| 12 | C6, C7 scratch rehearsals (T7-a, T7-b, T7-c) and the kernel baseline pair (A2) | 6, 7 | marketplace `apps/api/prisma/split/baseline/**` for the kernel pair (location of the kernel baseline is UNVERIFIED, A2 of the decision note names 3 ledger entries including EMPI DDL); Clinic NEW scratch scripts | **597 merged** (it creates the Marketplace pair and drift allowlist) | 1 to 6 | 2 | 1 | M | Fresh and upgrade on throwaway PostgreSQL 18: ledger rows equal directories, 0 unfinished, checksums equal, drift gate = exactly the 15 named tables and 0 other statements; `not_valid_constraints` explained |
| 13 | C3 rolecheck parametrised for 3 databases | 3, 2 | Clinic NEW additive script (the existing embedded script is hash-checked, never edit it) and test | none for the scratch form; TEST run is B4 | all | 2 | 1 | S to M | Role prefix and database name as parameters; scratch run for all three; failures 0, denials per database at least 123 |
| 14 | W4 commission-owner port and Provider guard 14 to 20 money tables | 9, 11 | backend-components NEW `src/common/ports/commission-owner.port.ts` (pay-owner pattern), provider-services guard list | **class C**: coordinator adopts W643 route R2 first; 1, 2 for port-definitions file order | 1, 3, 4, 5 | 4 (money, MOCK only) | 2 plus finance lane | M | Same signed, tenant scoped, idempotent shape as `pay-owner`; tests T-B1 to T-B7 of W643 (0 of 20 money tables written through the Marketplace connection) |
| 15 | W3 owner zone `PLATFORM` (T6) | 1, 10 | backend-components `OwnerZone` and `ZONE_READ_OWNER` additive, per-model read allow-list (never a wildcard) | 183 merged (X3, 177 overlap on `owner-reads.port.ts`) | 1, 3, 4, 5 | 3 | 2 | M | Allows `ZoneReads.of('PatientProfile')` to be remote; replicated fields must be a subset of what the `patient-identity` port already names |

Suggested start set (disjoint, can run in parallel today): 1, 3, 4, 5, 6, 11, 13. Task 2 waits only for the X3 merge of 177 (or a main merge). 7 starts after 3 names its file split. 8 to 10 and 12 and 15 are queued behind the named merges.

## 3. Not proposed: needs a founder decision, or is not an agent task

| Item | Class | Why |
|---|---|---|
| Signature of the C15 independent verification report | D | founder-owned path |
| S04 reviewer click, S10 `tofu apply` of `kiorly.sites` additions, S11 launch-locked flag approval, V8(b) and V12 privileged step-up reads | D | founder MFA session 1 |
| Retire old login roles (N7), drop old Marketplace copies, P5b `VerticalBooking` drop, `split_*` retirement | G | irreversible; criteria 2 and 5 reach MET only after these |
| Any change of a flag default, class or gate; lifting a LAUNCH_LOCKED or MFA-gated flag; LIVE rollout of any wave | D or G | unchanged |
| Marketplace holding a platform credential; a contract step that drops non-owned copies | G | weakens criteria 2 and 3 |
| New clinical or identifying fields in W3 replicas; any legal value in W4 (refund window, reserve, hold); a changed audit retention or turned-off audit | F or G | professional validation |
| Larger host or paid capacity for a second owner container | E | new spend |
| Setting the RTO target of criterion 13 (300 s is a proposal) | coordinator, engineering | not an agent task until stated |

Windows B1 to B5 and windows 1 to 6 of the closure plan are coordinator-run (TEST pre-approved, one at a time, host lock) and are not listed as agent tasks here; they depend on tasks 1 to 3, 5, 12, 13 and on the Phase B PR, which has not been opened.

## 4. Non-claims

CODE-READ and `gh` file lists only; I did not run any task. UNVERIFIED: whether DeepSeek holds an unrecorded claim on the C9 harness (item 3); the kernel baseline location; whether R1 needs a role or a list (T3 allows either). Review counts and sizes are estimates. No criterion status changes.

`[creative-tools]` n/a.
