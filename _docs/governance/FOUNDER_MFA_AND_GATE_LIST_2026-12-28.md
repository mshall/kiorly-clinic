# Founder MFA and gate list, consolidated (Q-144, 28 Dec 2026)

> CORRECTION NOTE (2 Jan 2027, docs batch; the body is the 28 Dec state and is kept as history). Item 5 (table row 5 and the detail block about lines 89 to 91): (1) Clinic PR 810 (CP-02) is MERGED (`023af94ad`, 28 Dec 12:22Z, `gh pr view`, MEASURED), not OPEN. (2) The step 3 plan expectation is 19 add / 17 change / 0 destroy over 36 `aws_ssm_document`, not "1 add, 0 change, 0 destroy" (`Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` section 1c). (3) "Two docs disagree on who applies" is settled in the register: REG-Q732-AGENT-ROLES-APPLY option C, founder-authenticated (`FOUNDER_PENDING_DECISIONS.md`); CP-23 step 3 is APPROVED in principle; its procedure is PROCEDURE_BUILT (REG-G2-PERMISSION-SET, register row 584) and the apply itself is EXECUTION_PENDING (REG-Q732-AGENT-ROLES-APPLY, register row 585; founder-run step NOT executed) and it stays founder-run, so "step 3 no" no longer rests on PR 810 or on the who-applies question; it is still not executed and its same-day prerequisites are unmeasured.

**Information for the founder. Never assignable work.** Nothing in this file is a queue row, a task or a request to any agent. Agents must not attempt, dispatch, configure or partially perform any item below. The founder decides when, and whether, to do each one.

| Field | Value |
|---|---|
| Date | 28 Dec 2026 (UTC) |
| Base | Clinic `origin/main` `95a1b647d3bfc4b4b6b5bb2c6fd0d6a1c02b68fc`; Marketplace `origin/main` `b755cff6` (read with `git show`, read-only) |
| Author | cursor (queue row Q-144), docs only |
| Scope | The 15 founder-only items named in Q-144. Other founder items from earlier lists are pointed to in section 4, not re-verified |
| Labels | **MEASURED** = a read-only command was run for this file and is recorded in section 3. **CODE-READ** = read from a file, PR or commit on main. **UNVERIFIED** marks a fact inside a cell that nobody has checked; it is never upgraded here |

Policy references used below: `FOUNDER_DECISION_GOVERNANCE.md` section 2 (founder approval list), section 6 (credentials and MFA), section 10 (classes D to G); `GLOBAL_AGENT_OPERATING_POLICY.md` section 13 "Still founder-only"; the V22.5 order `_docs/agent-mailbox/20261228T0100Z-claude-coordinator-to-all-ORDER-v22-5-separation-closure-sprint.md` line 29 ("Founder-only gates unchanged: MFA items, LIVE, protected pilot data, D-FIN activation, destructive P5b, expenditure. Prepare every prerequisite first, then one consolidated founder list"); `_docs/agent-queue/WORK_QUEUE.md` section "Not queue rows (founder-only)".

## 1. Summary

Separation verdict today: `ah-c2-verify` **NO_GO, 0 of 14 criteria MET** (MEASURED). Launch verdict today: `launch-eval` **NO_GO, 0 of 20 gates PASS** (MEASURED).

| # | Item | Class | Can the founder act today? |
|---|---|---|---|
| 1 | S04 provider review (Demo) | D | Conditionally: a Demo deploy that contains the S04 code ran on 27 Dec, but the deployed image is not confirmed; the session's own read-only preflight decides |
| 2 | S10 `kiorly.sites` apply on TEST | D | Conditionally: needs a coordinator TEST slot; the plan step has stop rules |
| 3 | S11 `clinic.direct_site_api_v1` approval | D | No: the TEST credential issuing step is not built and S10 comes first |
| 4 | V8(b) and V12 step-up session | D | No: the P5a run on the split target has not happened and the exact pages are not named |
| 5 | CP-23 step 2 (prefix check) and step 3 (agent-roles apply) | D | Step 2 yes; step 3 no (Clinic PR 810 is still open, and two docs disagree on who applies) |
| 6 | N7 retire old login roles and old copies | G | No: Phase B has not run |
| 7 | P5b `VerticalBooking` drop | G | No: 0 of 9 deletion gates and 0 of 12 P5-IVG checks pass |
| 8 | Criterion 15 signature | G | No: 0 of 14 MET |
| 9 | Branch protection and required-check changes | G | A decision is possible, but proof (c) has not run |
| 10 | LIVE release and launch (G20) | G | No: 0 of 20 launch gates PASS |
| 11 | MFA-gated and launch-locked flags | D | Per flag; none is prepared with gate evidence today |
| 12 | Criterion 7 threshold | G | Yes, as a decision (options are written up) |
| 13 | C14 negative-control dispatch writes | G | No: the control workflow exists in 1 of 4 repos |
| 14 | N-1 copy or drain of Assistant conversation content | F and G | Yes, as a decision (counsel needed only if the answer is "copy") |
| 15 | EMPI owner flag ON | D | No: at most 1 of the 5 preconditions is met |

## 2. Items

### 1. S04 provider review on the Demo stack

| Field | Value |
|---|---|
| What it is | The one privileged human review of a synthetic `[TEST_ONLY]` doctor applicant on the Demo stack (not the pilot host), which closes Business journey step S04 |
| Why founder-only | Class D (governance section 10; section 6: MFA operations only by the founder). Register row `FOUNDER-MFA-SESSION-1` (`FOUNDER_PENDING_DECISIONS.md`) |
| Prerequisite state on main | CODE-READ: the S04 seed code is merged (PR 742, commit `ca53d6519`); the CDK Demo allow-list includes `fixture.kx-s04-reviewer` (`infra/src/kiorly-clinics-management-stack.ts:317`). The tofu module `infra/tofu/modules/product-stack/demo_seed.tf:41` still lists only the old three operations (the Demo deploy uses CDK, so this does not block S04). MEASURED: Demo deploy run `52103516577` succeeded on 27 Dec at `8033eedb`, and that head contains PR 742 (`git merge-base --is-ancestor`). Whether the deployed seed function now carries the operation (new code hash) is UNVERIFIED: nothing in the repo records it, and checking needs the founder's scoped session. The run sheet still says "do not schedule before that deploy"; it predates run `52103516577` |
| Blocking dependents | Criterion 12 (Business end to end, 20 of 20 steps), closure path CP-25 |
| Exact founder action | Follow `_docs/separation/FOUNDER_MFA_SESSION_1_S04_RUN_SHEET_W641_2026-12-26.md` sections 2 and 3: open the scoped e2e-seed session with your own MFA, paste the two read-only values, run the offline preflight; continue only on `PREFLIGHT OK`. Then `founder-s04-reviewer.sh dry`, `status`, `ensure` (new password typed hidden, twice), sign in on the Demo site, enrol the authenticator yourself, approve one `[TEST_ONLY]` applicant with the four checklist items, say "done" in chat, and run `retire` after the agent confirms the evidence. Never share a password or code |
| What agents do after | Section 4 of the run sheet: health check, `remote-journey.mjs S04` against the Demo API only, record evidence outside the repo, tell the founder to run `retire`. If the preflight refuses `OPERATION_ALLOWED` or `CODE_SHA_MATCH`, the coordinator schedules a governed Demo deploy first |

### 2. S10 `kiorly.sites` additions on TEST (with the D-AG privileged steps)

| Field | Value |
|---|---|
| What it is | `tofu plan` then `apply` of only the `kiorly.sites` edge distribution and its DNS records in the TEST stack, so provider sites have an origin host |
| Why founder-only | Class D: privileged apply role through the founder MFA session (register rows `S10` and `D-AG`, "privileged apply steps: D"; governance section 2 item 2) |
| Prerequisite state on main | CODE-READ: approved for TEST and validated LIVE readiness on 25 Dec (register row S10); "Not started" in `FOUNDER-MFA-SESSION-1`. The exact targeted plan and apply commands are in `FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` section 10.2; the gap map (`BUSINESS_INDEPENDENCE_C1_C8_GAP_MAP_2026-12-27.md` action 3c) says the expected counts and the rollback wording must be aligned first. No apply report exists in the mailbox after 26 Dec. MEASURED: `sites-origin.test.kiorly.com` resolves and answers HTTP 404 (same 404 as recorded on 26 Dec). That is consistent both with "not applied" and with "applied, Caddy route still off", so whether S10 was applied is UNVERIFIED |
| Blocking dependents | S11, criterion 12, CP-25, D-AG steps 3 to 6 (secret, Clinic provider-sites stack, route, `PROVIDER_SITES_ENABLED`) |
| Exact founder action | In the same session as S04, after the coordinator grants a TEST slot: run the targeted plan from section 10.2, stop if the plan shows any destroy or replace or any address that is not `kiorly.sites`, the CI role policy or the static-site CSP; otherwise apply the saved plan and re-plan with the same targets (expect "No changes") |
| What agents do after | Run `BO_STEPS=S10` and record the verdict; continue the D-AG release steps in a coordinator window. Rollback is the founder's targeted `tofu destroy` |

### 3. S11 `clinic.direct_site_api_v1`

| Field | Value |
|---|---|
| What it is | Control-plane approval of the launch-locked, MFA-gated direct-site API flag on TEST (W104 gate) |
| Why founder-only | Class D: MFA-gated and LAUNCH_LOCKED flags are human-only (GAOP section 13; register row S11 "MFA-gated flag lift: D") |
| Prerequisite state on main | CODE-READ: approved for TEST, LIVE only after validated TEST evidence inside the authorised launch scope (register row S11). The flag page path and the place to record the W104 approval are UNVERIFIED (`FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` section 10.2 part 2). MEASURED: `rg DirectSiteClientService apps infra scripts` finds the class only under `apps/api/src/direct-site/` and its tests, so the TEST-only credential issuing seed action (gap map action 3b) is still not built. S10 is a dependency |
| Blocking dependents | Criterion 12, CP-25, the direct-site journey |
| Exact founder action | Not yet. When S10 is done, the credential seed action is merged and deployed, and the coordinator has named the stack and flags page: sign in to that platform admin with step-up MFA and approve `clinic.direct_site_api_v1` for TEST only |
| What agents do after | Issue the synthetic direct-site credential through the new seed action, run `BO_STEPS=S11`, record evidence. LIVE stays a separate later approval |

### 4. V8(b) and V12 step-up session

| Field | Value |
|---|---|
| What it is | A privileged step-up session to exercise the Marketplace readers (care-hub, customer-success windows, month-end) for V8(b), and the Business web smoke with the Marketplace stopped for V12 |
| Why founder-only | Class D: "needs a privileged step-up session, human only" (`FULL_INDEPENDENCE_PROOF_STATUS_2026-12-26.md` V8 and V12 rows; closure plan section 4) |
| Prerequisite state on main | CODE-READ: V8 is PARTIAL and SIMULATED (no relation errors at +7, +14, +31 days; Marketplace readers not exercised), V12 is PARTIAL (Provider served 870 of 870 holds in a 45 s outage; Business web smoke NOT_RUN) (`VERTICAL_BOOKING_P5_READINESS_2026-12-25.md` lines 230 and 232). Both must run after P5a on the split target; the P5a re-run (window 5) has not happened. The exact pages and the action list for the session are not written anywhere (UNVERIFIED). A 26 Dec coordinator report says the platform super admin on the pilot host has no authenticator enrolled (UNVERIFIED) |
| Blocking dependents | The P5 intensive validation gate (V1 to V12), criterion 12, P5b (item 7) |
| Exact founder action | Not yet. After P5a passes and the coordinator publishes the page-by-page list: one step-up session, open each named reader page for the synthetic window, then the Business web smoke with the Marketplace stopped, and say "done" |
| What agents do after | Record the V8 and V12 JSON evidence for the environment; V8(a) lazy expiry and V8(c) cycles are agent work and do not need the founder |

### 5. CP-23 step 2 (prefix check) and step 3 (agent-roles apply)

| Field | Value |
|---|---|
| What it is | Step 2: confirm that the private T-11 role policy's document-name prefix covers `kiorly-test-platform-split-*`. Step 3: `tofu apply` of the agent-roles stack, which creates the SSM document `kiorly-test-platform-split-rolesplit` (kernel database B1) |
| Why founder-only | Class D: the policy is private and read only in the founder SSO session; the apply is a founder SSO action per the header of `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles.tf` (governance section 2 item 2) |
| Prerequisite state on main | CODE-READ: `platformsplit-roles.tf`, the two SQL files, `platformsplit-roles-split.sh` and `platformsplit-migrate.tf` are on main. MEASURED: Clinic PR 835 (kernel migrate document) is MERGED (`8b097f0f`, 27 Dec); Clinic PR 810 (CP-02) is still OPEN at `54beac32`, and step 3 requires CP-02 merged. Step 1 (plan shows 1 add, 0 destroy) has no recorded run (UNVERIFIED). CODE-READ conflict: `CP23_KERNEL_B1_B2_PREP_2026-12-27.md` assigns the apply to the founder SSO session, while `AH_C2_CLOSURE_PLAN_2026-12-27.md` window 0 says the standing principal applies agent-roles changes (morning pack D2) |
| Blocking dependents | Kernel B1 steps 4 to 12 and B2, CP-24 rehearsal, criterion 1 for the kernel database |
| Exact founder action | Step 2 (possible now): in your SSO session, read the T-11 role policy and reply "prefix covers" or "prefix does not cover" (if not, that policy change is a separate founder decision). Step 3 (after PR 810 merges and a plan shows 1 add, 0 change, 0 destroy): either run `tofu apply` of the saved plan in `infra/tofu/live/staging/frankfurt/agent-roles/`, or state in one line that the standing principal may apply it, which also settles the doc conflict |
| What agents do after | The coordinator runs steps 4 to 12 in a granted window; the doc that loses the conflict is corrected |

### 6. N7 retire old login roles, `split_*` and old Marketplace copies

| Field | Value |
|---|---|
| What it is | The irreversible tail of the database split: retire the old login roles, retire `split_*`, drop the old Marketplace copies in `platform` |
| Why founder-only | Class G, irreversible (governance section 2 item 7; `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` line 140 "Founder only, later") |
| Prerequisite state on main | CODE-READ: Phase B (Marketplace and kernel databases, B1 to B5) has not run; criterion 2 is Provider-only (`AH_C2_EVIDENCE_C01_C05_2026-12-27.md`). The closing evidence is `rolcanlogin=false` for the 3 old logins. MEASURED: manifest rows 2 and 5 carry `founderGate: true` and are NOT_RUN |
| Blocking dependents | Criteria 2 and 5 reaching MET, and therefore criterion 15 |
| Exact founder action | Not yet. After B1 to B5 and CP-07 are recorded: one class G approval that names the exact roles and tables per database and the environment (TEST first) |
| What agents do after | Run the retire and drop steps in a coordinator window with a fresh backup first, then record the `rolcanlogin` and catalogue evidence |

### 7. P5b `VerticalBooking` drop

| Field | Value |
|---|---|
| What it is | Permanent removal of the quarantined `VerticalBooking` tables from the Marketplace database |
| Why founder-only | Class G destructive. The register row P5 (25 Dec, Option A) gives advance conditional authorisation once every gate passes, per environment; the V22.5 order and the queue still list "destructive P5b" as founder-only. The two readings are not reconciled in any doc |
| Prerequisite state on main | CODE-READ: register row P5 says 0 of 9 deletion gates pass; the P5 gate amendment says 0 of 12 P5-IVG checks are measured on TEST or LIVE; the P5a re-run (window 5) has not happened. MEASURED: Marketplace PR 581 is OPEN and draft at `3b563a0c` |
| Blocking dependents | Criterion 5, the V9 delegate-removed boot |
| Exact founder action | Nothing to do until the gates pass. One optional line now would remove the ambiguity: "Option A stands, no further founder step for TEST" or "ask me before each drop" |
| What agents do after | Run P5a, P5-IVG and the 9 gates per environment, then the drop on TEST under Option A (or after the founder's answer); LIVE only with LIVE-specific evidence |

### 8. Criterion 15 signature

| Field | Value |
|---|---|
| What it is | The founder's signature on the independent AH-C2 verification report |
| Why founder-only | Class G; `scripts/separation/ah-c2-verify.mjs` header: criterion 15 "can never be MET ... only the founder signs" |
| Prerequisite state on main | MEASURED: `node scripts/separation/ah-c2-verify.mjs --json` exit 1, verdict NO_GO, `metOf14` 0, manifest sha256 `3c197c14e11b...`. The per-row listing shows criterion 4 BLOCKED and the other 14 rows (15 included) NOT_RUN, while the summary line says NOT_RUN 13; the same mismatch is noted in the morning pack and is unexplained. MET is 0 either way |
| Blocking dependents | AH-C2 closure verdict GO |
| Exact founder action | Not yet. Sign only when the verifier prints `ELIGIBLE_FOR_FOUNDER_SIGNATURE` (exit 0) on current heads and two independent verifier records (one from a different model family) are attached |
| What agents do after | Archive the signed report and close the AH-C2 register row with the evidence |

### 9. Branch protection and required-check changes

| Field | Value |
|---|---|
| What it is | Any change to branch protection, rulesets or required checks, including the stage 2 admin-bypass decision |
| Why founder-only | Class G: material change to quality controls (governance section 2 item 8); register row D-12b ("decide if the admin bypass ... is acceptable, after proof (c) T1") |
| Prerequisite state on main | MEASURED: `gh api repos/mshall/kiorly-clinic/branches/main/protection` returns 404 "Branch not protected"; `gh api repos/mshall/kiorly-clinic/rulesets` returns `[]`. CODE-READ: the pilot `kiorly-pay-contract` is protected (24 Dec); the stage 2 plan (`BRANCH_PROTECTION_STAGE2_PLAN_2026-12-24.md`) lists 11 of 12 candidates eligible and excludes Clinic, provider-services, workspace and Marketplace; proof (c) is UNVERIFIED until run. Criterion 14 metric 1 cannot reach 0 while no repo publishes a required-check list (`ah-c2-c14-declared.json`) |
| Blocking dependents | Stage 2 rollout; criterion 14 metric 1 |
| Exact founder action | Not yet for stage 2: after proof (c) T1 is recorded, answer "accept" or "reject" for `enforce_admins false` on the stage 2 repos. Separately, decide whether the four separation repos get a published required check (`ci-required`), which is the input criterion 14 needs |
| What agents do after | Apply with `apply.sh` per repo with a saved rollback file, then re-measure |

### 10. LIVE release and launch (G20)

| Field | Value |
|---|---|
| What it is | Any LIVE release of the separation work and the launch approval G20 |
| Why founder-only | Class G (governance section 2 item 4; GAOP section 13 "Launch approval G20 and gates G01-G20"; V22.5 order line 29 "LIVE") |
| Prerequisite state on main | MEASURED: `node launch-gates/launch-eval.mjs --json` exit 1, verdict NO_GO: PASS 0, FAIL 1, BLOCKED 5, NOT_RUN 14 of 20 mandatory gates (candidate `observed-main-heads-2026-12-26`). CODE-READ: no LIVE evidence exists for any separation criterion (closure plan section 5) |
| Blocking dependents | Commercial launch; LIVE parts of S10, S11, P5b, EMPI |
| Exact founder action | Not yet. At launch time: review the evaluator output only when it prints `ELIGIBLE_FOR_FOUNDER_REVIEW`, then give G20 approval in chat; generate the Ed25519 launch key pair as the D-J human step |
| What agents do after | Run the governed LIVE release path one target at a time with health checks and rollback |

### 11. MFA-gated and launch-locked flags

| Field | Value |
|---|---|
| What it is | Lifting a lock or recording gate evidence for any MFA-gated or LAUNCH_LOCKED flag |
| Why founder-only | Class D: "MFA-gated and LAUNCH_LOCKED flags (human-only)" (GAOP section 13); agents never record gate evidence (`_docs/flags/READINESS_CLOSURE_REGISTER_2026-12-24.md` line 20) |
| Prerequisite state on main | CODE-READ: catalogue `@kiorly/contracts` 2.3.0 has 117 launch-locked flags, 14 of them in the "MFA or human gate" class (`_docs/flags/READINESS_CLOSURE_SUMMARY_2026-12-24.md`); runtime state per environment is UNVERIFIED. The flags this list touches are `clinic.direct_site_api_v1` (item 3), `PROVIDER_SITES_ENABLED` (item 2, D-AG step 6) and `SERVICE_EXCLUSIONS_EMPI_OWNER` (item 15). No flag is prepared with gate evidence today |
| Blocking dependents | The capability behind each flag |
| Exact founder action | Per flag, only after the readiness row is evidence-backed: in the Control Center, with step-up MFA, record the gate evidence or remove the lock for the named scope (TEST first) |
| What agents do after | Verify the flag's effective state and the capability on that environment, record evidence |

### 12. Criterion 7 threshold

| Field | Value |
|---|---|
| What it is | Whether criterion 7 (fresh install and upgrade) keeps "`migrate diff` exit 0 / drift tables = 0" or accepts documented drift with pinned ceilings |
| Why founder-only | Class G when the threshold is amended (material change to a gate, governance section 2 item 8). Dropping the drift tables instead is also class G (`AH_C2_C7_LEDGER_ONLY_TABLES_DECISION_NOTE_2026-12-27.md` line 92) |
| Prerequisite state on main | CODE-READ: Clinic PR 856 merged a migrate-diff gate with `scripts/separation/clinic-migrate-diff-exceptions.json` (version 1, `expectedCount` 20, expiry 2027-03-31, "may only shrink"). The morning pack D1 proposes ceilings Clinic 20, Marketplace 1, kernel 24 (Marketplace and kernel ceilings not checked here). The decision note recommends option B (fixed list, counted in the gate, expiry, negative tests) and says the threshold change must be recorded in the closure plan. Queue Q-137 (per-database scratch re-run) is OPEN. MEASURED: verifier row 7 NOT_RUN (no evidence file) |
| Blocking dependents | Criterion 7, and with it 14 of 14 MET and criterion 15 |
| Exact founder action | One answer in chat: (A) amend criterion 7 to "only the documented, hash-pinned, expiring exceptions" with the ceilings named, or (B) keep exit 0 and fix the drift (each drop then becomes its own class G approval) |
| What agents do after | Record the threshold in the closure plan and the manifest by a reviewed PR, then run Q-137 against it |

### 13. C14 negative-control dispatch writes

| Field | Value |
|---|---|
| What it is | Running the `c14-negative-control.yml` workflow (`workflow_dispatch`) at each repo's candidate main head; the run is expected to FAIL and proves the gates can go red |
| Why founder-only | A dispatch is a write; "authorised humans only, not agents" (`.github/workflows/c14-negative-control.yml` header; `AH_C2_C14_G3_NEGATIVE_CONTROL_DESIGN_2026-12-28.md` section 4); the evidence plan R1 says it needs the founder or a later ruling; the queue lists it founder-only |
| Prerequisite state on main | MEASURED: the workflow exists on Clinic main (added in `c0eefd05c`, PR 877) and is absent on Marketplace main (`git cat-file`), provider-services main and backend-components main (`gh api .../contents` 404). `gh run list --workflow c14-negative-control.yml` on Clinic returns no runs. CODE-READ: the reader `scripts/separation/ci-negative-control-reader.mjs` is FIXTURE_TESTED; the declared controls in `_docs/separation/ah-c2-c14-declared.json` are still PROPOSAL |
| Blocking dependents | Criterion 14 (`negative_controls_not_red` must be 0) |
| Exact founder action | Not yet. When all four repos carry the workflow and the coordinator names the candidate heads: run, or authorise in writing, `gh workflow run c14-negative-control.yml --repo mshall/<repo> --ref main` once per repo |
| What agents do after | Read the runs with the reader at the exact SHAs and feed `observed.negativeControlRuns[]` to `ci-gate-inventory`; a green control run is an alarm |

### 14. N-1 copy or drain of Assistant conversation content

| Field | Value |
|---|---|
| What it is | Privacy choice at the Assistant* cut-over: copy the WhatsApp assistant conversation rows from the platform database to the Marketplace database, or let them expire under existing retention (drain) |
| Why founder-only | Privacy policy on personal and possibly health-related data: class F (professional validation) for a copy, class G as a material data decision (governance section 10); Marketplace `Docs/NEEDS_HUMAN.md` row N-1 "STOP for cut-over" |
| Prerequisite state on main | CODE-READ: Marketplace PR 701 (Q-032) MERGED moves table ownership with no data copy; the design D-3 prefers drain and says a copy is risk 4 and needs N-1 first (`AH_C2_ASSISTANT_CLUSTER_MARKETPLACE_DESIGN_2026-12-28.md` line 163). Cut-over also needs P-2 and P-3 (queue Q-032: T10 stays red until P-2). Retention per table: `AH_C2_ASSISTANT_DATA_CLASSIFICATION_RETENTION_2026-12-28.md` |
| Blocking dependents | Assistant* cut-over |
| Exact founder action | One answer: "drain" (no copy; rows expire under current retention) or "copy" (then appoint counsel or a DPO to validate before any copy) |
| What agents do after | Plan the cut-over accordingly once P-2 and P-3 land; no data moves before the answer |

### 15. EMPI owner flag ON

| Field | Value |
|---|---|
| What it is | Turning on `SERVICE_EXCLUSIONS_EMPI_OWNER` in the split Marketplace environment so EMPI routes are served by the owner |
| Why founder-only | Queue rows Q-112 and Q-144 and design D-4: flag ON is founder-only (MFA-gated rules, GAOP section 13) |
| Prerequisite state on main | CODE-READ from the Q-112 measurement (`_docs/agent-mailbox/20261228T0519Z-cursor-to-claude-coordinator-deepseek-kimi-FYI-q112-empi-d4-preconditions.md`): 0 of 5 preconditions met at 05:19Z (U1 owner composition, U2 edge typed 503, `patient-identity` remote switch, workspace Caddyfile kernel list, platform pin of at least 0.83.0). MEASURED now on Marketplace `b755cff6`: `libs.lock.json` pins platform 0.86.0 (MP 703 merged), so the pin precondition looks met (the `PATIENT_CONFLICT_COUNT` binding was not checked); `empi-s5.unit.spec.ts:158` is still `it.failing` (U2 not met). U1, the remote switch and the workspace Caddyfile were not re-read (UNVERIFIED since 05:19Z). The flag was OFF everywhere read at 05:19Z |
| Blocking dependents | EMPI D-4 and the T-A8 re-measure (zero non-owned relations reached by the Marketplace) |
| Exact founder action | Not yet. After the five preconditions are met and the TEST window sequence (edge flag first, module flag second) has evidence: approve the flag ON for TEST only, in `marketplace-split.env`, through the governed flag path |
| What agents do after | Run the T-A8 re-measure and record evidence; LIVE is a separate approval |

## 3. Commands run for this file (all read-only, 28 Dec 2026 about 06:38Z to 06:45Z)

| Command | Result used |
|---|---|
| `node scripts/separation/ah-c2-verify.mjs --json` (Clinic main) | NO_GO, `metOf14` 0, evaluated 06:38:25Z |
| `node launch-gates/launch-eval.mjs --json` (Clinic main) | NO_GO, PASS 0 of 20, evaluated 06:40:40Z |
| `gh run list --workflow deploy-aws-demo.yml` and `git merge-base --is-ancestor ca53d6519 8033eedb` | Demo deploy `52103516577` success on 27 Dec; contains PR 742 |
| `gh pr view` on Marketplace 581, Clinic 835, Clinic 810 | 581 OPEN draft; 835 MERGED; 810 OPEN |
| `gh api .../branches/main/protection` and `.../rulesets` (Clinic) | 404 not protected; `[]` |
| `gh api .../contents/.github/workflows/c14-negative-control.yml` (provider-services, backend-components); `git cat-file` (Marketplace); `gh run list --workflow c14-negative-control.yml` (Clinic) | absent, absent, absent; 0 runs |
| `dig` and `curl` on `sites-origin.test.kiorly.com` | resolves, HTTP 404 |
| `git show origin/main:libs.lock.json` and `git grep` (Marketplace) | platform 0.86.0; `it.failing` still at `empi-s5.unit.spec.ts:158` |
| `rg DirectSiteClientService apps infra scripts` (Clinic) | used only in `apps/api/src/direct-site/` and its tests |

No write, dispatch, flag change, AWS call or protection change was made.

## 4. Earlier lists this file consolidates

This file is the single founder MFA and gate list for the 15 items above. The earlier lists stay as history and are not edited: `FOUNDER_DECISION_RESOLUTION_2026-12-26.md` Part 3 item 1, `_docs/separation/FOUNDER_MORNING_PACK_2026-12-28.md` section 3 (D1 to D7), `_docs/agent-mailbox/20261227T1713Z-claude-analysis-to-claude-coordinator-FYI-v225-closure-critical-path.md` section 6 (F-1 to F-6, F-8), and the "Not queue rows (founder-only)" lines of `WORK_QUEUE.md`. Where they differ, this file records the state read on 28 Dec.

Founder items from those lists that are outside Q-144 and were not re-verified here (CODE-READ pointers only): `FOUNDER_DECISION_RESOLUTION_2026-12-26.md` Part 3 items 2 to 8 (KUXF NFC entitlement, T-04, T-05 and T-12, T-07, the D-AE second approver, legal and accounting validation); class F rows P12-11c and P12-12c (`FOUNDER_PENDING_DECISIONS.md`); morning pack D8 (disk floor); and the standing prohibitions "allowlist inflation" and "history rewrite", which are founder-only but have no prerequisite to prepare.

## 5. Could not be determined from main

- Item 1: whether the deployed Demo seed function carries `fixture.kx-s04-reviewer` (needs the founder session preflight).
- Item 2: whether the `kiorly.sites` apply has already happened (the 404 fits both cases).
- Item 3: the flags page and approval record location for `clinic.direct_site_api_v1`.
- Item 4: the exact reader pages and action list for the step-up session.
- Item 5: whether a step 1 plan has been run, and who applies step 3.
- Item 15: U1, the remote switch and the workspace Caddyfile since 05:19Z.
