# FOUNDER-MFA-SESSION-1 readiness pack (30 Dec 2026)

Author: independent preparation worker (claude). Docs only, read-only. Nothing was applied, activated, recorded or contacted: no `tofu apply`, no TEST or LIVE call, no flag, MFA, secret or data touched. The only commands run were `git` reads and the offline verifier `node scripts/separation/ah-c2-verify.mjs`.

Basis: Clinic `origin/main` `4e144b71c` (30 Dec 2026), Marketplace `origin/main` `204219bc` (read with `git show`, read-only). Account ids, host instance ids, secrets and codes are redacted (`<TEST-ACCT>`).

Labels: **CODE-READ** (read in a repo file at the stated head), **MEASURED** (a command run by this worker, or recorded as measured by a named earlier row; the source is named), **UNVERIFIED** (not observed), **MISSING** (the artefact does not exist yet; the owner is named). No URL, hash or number below is invented: where one does not exist it says MISSING.

Sources read: `FOUNDER_ACTION_CHECKLIST_2026-12-30.md`, `FOUNDER_MORNING_PACK_2026-12-28.md`, `Q440_S11_DIRECT_SITE_API_TEST_PLAN_2026-12-28.md`, `AH_C2_CLOSURE_PLAN_2026-12-27.md`, `AH_C2_EVIDENCE_RECONCILIATION_2026-12-30.md`, `CP23_KERNEL_B1_B2_PREP_2026-12-27.md`, `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md`, `FOUNDER_MFA_SESSION_1_S04_RUN_SHEET_W641_2026-12-26.md`, `S04_DEMO_REVIEWER_RUNBOOK_W596_2026-12-26.md` (section 7), `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md` and `Q448_PROVIDER_SITE_INFRA_VALIDATION_2026-12-29.md`, `_docs/governance/Q446_C7_THRESHOLD_INVESTIGATION_2026-12-28.md`, `Q425_C7_SCRATCH_MEASUREMENT_2026-12-28.md`, queue rows Q-425, Q-440, Q-446, Q-447, Q-448, Q-612 to Q-616, Q-709, Q-710, the register batch of 30 Dec in `FOUNDER_PENDING_DECISIONS.md`, and the mailbox files named in section 9.

## 1. Summary (one line per item)

| Item | Verdict | Blockers (short) | Owner of the gap | Queue row |
|---|---|---|---|---|
| S04 provider review | **NOT READY** | Deployed Demo image carrying the operation is unverified and the expected `CodeSha256` is not recorded; applicant `PENDING` unverified; the target is the Demo stack, not the shared TEST host named in the checklist | deepseek (read-only preflight), coordinator (C12 mapping) | Q-447 (docs DONE) plus NEW ROW |
| S10 `kiorly.sites` apply | **NOT READY, and the checklist item is stale** | `kiorly.sites` is already applied (MEASURED 29 Dec). The real remaining privileged work is the provider-sites edge (11 add). No saved plan, no plan hash, no plan checker; three open decisions; secret not created | deepseek (plan evidence), coordinator and founder (decisions) | Q-448, Q-613, Q-615, Q-616, NEW ROW |
| S11 flag `clinic.direct_site_api_v1` | **NOT READY** | It is not a separate action: the lock lifts only through the W104-DSITE gate record. Three founder-only or coordinator blockers are not on the checklist (F-c, snapshot route 404, G5 transport) | claude-coordinator, founder, deepseek | Q-440, Q-709, Q-710, NEW ROW |
| W104-DSITE gate record, then revoke | **NOT READY** | Independent security review verdict is CHANGES_REQUESTED at record; the harness fix merged but no updated verdict; step 0 persisted-row readback and the N0 pre-gate run do not exist | kimi (review), deepseek (step 0), coordinator | Q-440 |
| D1 criterion 7 `drift_tables` | **READY as a decision only** (no MFA, no tool). It cannot by itself produce a PASS | Still outstanding after the 30 Dec batch. Recording the answer needs a reviewed manifest PR before the head freeze | founder (decision), coordinator (manifest PR), deepseek (Q-495 if Option A) | Q-425 and Q-446 (DONE), Q-495 (OPEN) |
| D2 CP-23 steps 2 and 3 | **Step 2: READY to join. Step 3: NOT READY** | Still outstanding. Step 3 needs a recorded plan of 1 add / 0 change / 0 destroy, a window grant, the host lock free and at least 12 GiB free; the apply-owner conflict between two docs is unresolved | founder (step 2), coordinator (step 3 window and conflict ruling), deepseek or kimi (plan) | none (NEW ROW) |
| C15 signature | **NOT REQUESTED (correct)** | Verifier at this head: 0 of 14 MET, `NO_GO`; candidate SHAs null | coordinator | none |

Result: the session is **not** ready to schedule. No item may be presented to the founder as a "do this now" until its gate in section 8 passes.

## 2. Corrections the checklist needs (evidence for each)

`FOUNDER_ACTION_CHECKLIST_2026-12-30.md` is a good frame but five statements do not match the sources. This pack does not edit it (Q-449 owns the consolidated founder list); the coordinator folds these in.

| # | Checklist statement | What the sources show | Label |
|---|---|---|---|
| C-1 | Item 2: "`apply` of the `kiorly.sites` additions only" | Already applied: CloudFront distribution for `sites-origin.test.kiorly.com`, A/AAAA records, 5xx alarm, CI invalidation and CSP delta, workspace state serial 83 (Q-448 doc section 2.1, 29 Dec). What is not applied is the provider-sites tenant edge: **11 add, 0 change, 0 destroy** | MEASURED (Q-448, read-only, 29 Dec) |
| C-2 | Item 3 (S11 lift) listed before item 4 (W104-DSITE) | There is no separate lock-lift. The lock opens only when the gate evidence is recorded (F-a). Item 3 is the readback and E2E that follow item 4 | CODE-READ (Q-440 plan 1.2, 2, 4) |
| C-3 | Item 3 depends on item 2 (S10) | The Q-440 plan contains no S10 or provider-sites dependency (search of the plan for `S10`, `sites-origin`, `provider-sites`: no match). The morning pack D5 says S10 blocks S11; the plan does not. Treat the dependency as unproven; the plan governs | CODE-READ |
| C-4 | Item 1: "Platform admin on the shared TEST host" | S04 runs on the Demo stack (CloudFront host `d1ah2uwlpk1js0.cloudfront.net`). "No TEST host is needed for S04." The run sheet states S04 on TEST is not claimed. C12's acceptance text says env TEST: the mapping is unresolved | CODE-READ |
| C-5 | Items 3 and 4 need only one MFA step-up | Before F-a: F-c (registration of `kiorly-clinic` and the snapshot secret) is founder-only and TEST-verified absent, and G5 transport is founder-gated (IAM or infra) | MEASURED (kimi step 0 report) |

## 3. S04 provider review (Q-447)

Verdict: **NOT READY**.

What S04 really is (CODE-READ, runbook section 7.1): the privileged step is the Clinic **clinician verification decision** in the Doctor verification queue, performed by a platform super admin with privileged MFA. It is not a provider-services decision; the provider-services fixture `SYN-S04-ORG-0001` is not part of the founder step.

| Founder requirement | Where it stands |
|---|---|
| Synthetic provider | Applicant `[TEST_ONLY] Applicant` in organisation `[TEST_ONLY] KX Pricing Fixture (removable)`, user `applicant@kx-test-only.kiorly.test`, fixture `fixture.kx-test-only-plan` (CODE-READ). Reviewer account `s04.reviewer@kx-test-only.kiorly.test`, created by the founder helper `ensure` (CODE-READ). Real provider records are never touched (rule; fixture selects only the synthetic org) |
| Direct admin URL | Site `https://d1ah2uwlpk1js0.cloudfront.net` (Demo stack, CODE-READ). Review queue route `/platform/verifications` (CODE-READ), so the page is `https://d1ah2uwlpk1js0.cloudfront.net/platform/verifications` after sign-in (composed from two documented parts; **UNVERIFIED** as a loaded page, not opened by this worker) |
| Exact approval steps | Complete in runbook section 7.3 (F2-1 to F2-6) and run sheet sections 2 to 4. The commands are in those files; this pack does not copy them so there is one source. Two human MFA moments exist: the AWS MFA that opens the scoped e2e-seed session, and the reviewer's authenticator enrolment on the Demo site. Checklist item 1 mentions one |
| Expected readback | F2-1 `reviewerExists:false`, `applicantStatus:"PENDING"`, `pendingSynthetic` at least 1; F2-6 `applicantStatus:"VERIFIED"`, `reviewerMfaEnabled:true`; agent journey step reports `PARTIAL`, exit 0, `verdict` stays `null` (CODE-READ) |
| Rollback | `founder-s04-reviewer.sh retire` then `status` shows `reviewerActive:false`; delete the authenticator entry (CODE-READ, runbook 7.4) |

Gaps:

| Gap | Detail | Owner | Row |
|---|---|---|---|
| S04-G1 | A Demo deploy on 27 Dec succeeded (run `52103516577`, head `8033eedb`, contains PR 742). Whether the deployed function carries `fixture.kx-s04-reviewer` is UNVERIFIED. The expected `CodeSha256` from "the new Demo deploy record" is **MISSING** (the run sheet deliberately has no default). | deepseek: read the function configuration read-only (non-secret fields), record `CodeSha256`, handler, run the offline preflight on those values | NEW ROW (Q-447 follow-up) |
| S04-G2 | Applicant `PENDING` on the Demo database is UNVERIFIED (last measured 26 Dec) | deepseek (status readback by the coordinator-run provider half if needed; the run sheet says `ABSENT` triggers a rerun) | same new row |
| S04-G3 | Gate 6 (founder e2e-seed role may call `lambda:GetFunctionConfiguration`) is UNVERIFIED; the policy is private | founder confirms in session, no agent can | founder prerequisite, list in session |
| S04-G4 | Demo versus TEST: C12 says env TEST, S04 evidence is Demo only. Needs a coordinator ruling that Demo evidence satisfies S04 in C12, or a TEST design | claude-coordinator | NEW ROW or Q-449 |
| S04-G5 | The fixture clinic phone is well formed and not marked synthetic (finding P5, not changed) | deepseek (small follow-up) | optional |

## 4. S10 `kiorly.sites` and provider-sites apply (Q-448)

Verdict: **NOT READY**, and the checklist item names a step that is already done.

### 4.1 What is applied and what is not (MEASURED by Q-448, read-only, 29 Dec; not re-measured here)

| Piece | State |
|---|---|
| `kiorly.sites` API edge, `sites-origin` A/AAAA, 5xx alarm, CI invalidation, report-only CSP | Applied 25 Dec (workspace state serial 83). The workspace TEST plan is 0 add, 0 change, 0 destroy resource changes (outputs-only refresh pending, finding F7) |
| Provider-sites certificate, SNS topic, three expiry alarms | Applied 18 Dec (state serial 1). The topic has **zero subscriptions** (F3) |
| Provider-sites edge (the remaining plan) | **Not applied. 11 add, 0 change, 0 destroy** |
| `/kx/test/sites` secret, `KX_SITES_ROUTE=on`, `PROVIDER_SITES_ENABLED` | Not created, off, off |

### 4.2 Founder requirement: saved plan, hash, resource summary, zero destroy, every modification, rollback

| Required artefact | Status | Label |
|---|---|---|
| The actual saved plan file | **MISSING.** The 29 Dec plan was run with `-lock=false` and a placeholder secret, never saved for apply | MEASURED (Q-448 doc, section 3) |
| Plan hash | **MISSING** (no plan file exists, so no hash) | n/a |
| Resource-level summary | Available as the expected list of 11 addresses (below). It is a measured expectation, not the output of a saved plan | MEASURED (Q-448) |
| Zero-destroy verification | The 29 Dec read-only plan shows 0 destroy. A verifier that fails on any destroy, replace or update in the saved plan **does not exist** | MEASURED plan; checker MISSING |
| Impact of every modification | The forward plan has **0 changes**, so there is no in-place modification to assess. A change or destroy outside the 11 is a **STOP** (runbook). Plans that do contain changes exist only for other actions: rollback of `kiorly.sites` (0 add, 2 change, 4 destroy), alarm re-pointing (11 add, 3 change, 1 destroy), the journey policy update (1 add, 2 change). None of them is part of the proposed apply | MEASURED (Q-448) |
| Rollback procedure | Documented in `FOUNDER_APPLY_COMMANDS.md` "Rollback": instant route off; provider edge by ordered targeted destroys (wildcard DNS first, certificate and alarms last); `enable_edge = false` does **not** work (not wired through the live root); image rollback needs `ecr-protect.sh restore --manifest` first because the pinned tag expired | CODE-READ |

The 11 expected additions (CODE-READ from the runbook): `aws_acm_certificate_validation.wildcard` (wait only, certificate already ISSUED), `aws_cloudfront_key_value_store.ingress`, `aws_cloudfrontkeyvaluestore_key.ingress_secret` (writes the ingress signing key into state), `aws_cloudfront_function.host_header`, `aws_cloudfront_cache_policy.per_host`, `aws_cloudfront_origin_request_policy.ingress_signature`, `aws_cloudfront_origin_request_policy.journey`, `aws_cloudfront_multitenant_distribution.sites`, `aws_cloudfront_connection_group.sites`, `aws_cloudfront_distribution_tenant.wildcard`, `aws_route53_record.wildcard`.

Impact notes for the adds (CODE-READ; zero destroy is not the whole safety case):

- `aws_route53_record.wildcard`: from that moment every name under `test.kiorly.com` without an exact record resolves to the provider edge. Exact records keep winning. `www` and `mail` have no exact record (F6, Q-615), so they would resolve to the edge, which answers an empty 404.
- `aws_cloudfrontkeyvaluestore_key.ingress_secret`: the signing key lands in a **plaintext** state file (SSE-S3 only), unlike the Clinic stack (F9, Q-616). The runbook marks this STOP before step 4.
- The certificate alarms notify a topic nobody subscribes to (F3, Q-613): the apply makes expiry unmonitored unless the alarm topic is switched, and that switch itself adds a destroy.

### 4.3 Why a saved plan cannot be reviewed the way the founder asked today

The apply needs `origin_edge_secret` from Secrets Manager. A saved plan embeds variable values, so a plan made by an agent with a placeholder is not an apply artefact (it would write the placeholder into the KVS), and an agent must not read the real secret. The only valid saved plan is the one the founder creates in session. The readiness gap is therefore a **checker**, not a file: a script that takes the plan JSON (`tofu show -json`, sensitive values redacted by the tool), asserts exactly the 11 addresses with action `create`, no `update`, `delete` or `replace`, records `sha256` of the plan file, and prints a pass or stop line. Owner and row below.

### 4.4 Gaps

| Gap | Detail | Owner | Row |
|---|---|---|---|
| S10-G1 | Plan checker script plus its fixtures (11 creates, nothing else; red tests for an update, a delete, a replace, a 16-add empty state) and the exact founder commands to hash and save the plan | deepseek | NEW ROW (Q-448 follow-up) |
| S10-G2 | Decision F9: migrate the stack state to the KMS-encrypted backend or accept SSE-S3 | claude-coordinator and founder | Q-616 (OPEN) |
| S10-G3 | Decision on `www` and `mail` exact records or accepted 404 | coordinator and founder | Q-615 (OPEN) |
| S10-G4 | Decision on certificate alarm topic (11 add, 3 change, 1 destroy variant) | coordinator and founder | Q-613 (OPEN) |
| S10-G5 | Creation of `/kx/test/sites` (about 0.4 USD per month, called an extra paid commitment in the Q-448 scope row) needs explicit founder approval and is D-AG step 3, not covered by the forward plan | founder | NEW ROW, route to Q-449 |
| S10-G6 | Identity: the register says `kx-test-tofu-apply` through `kx-session-helper.sh` ROLE=apply; the runbook uses `AWS_PROFILE=aws-kiorly-profile`; the stack was created by another principal on 18 Dec. Which identity applies this stack is UNVERIFIED | deepseek | S10-G1 row |
| S10-G7 | Image rollback prerequisite (expired pinned tag, restore from the protected copy) and the journey route release | deepseek | Q-614 (IN REVIEW), Q-612 |
| S10-G8 | Corrected scope text: item 2 becomes "provider-sites edge apply" (and says what is already applied) | coordinator | Q-449 |

Founder-side effect of S10 (MEASURED by Q-448): the live `sites-origin` host answers a Caddy 404 while the route is off. After the edge apply the route is still off; a page is served only after the secret, a published snapshot and the human route gate exist.

## 5. S11 and W104-DSITE: corrected order (Q-440)

### 5.1 What the Q-440 plan says (CODE-READ)

1. A launch-locked flag has no tenant-scoped ON. It is effective for an organisation only if the environment's gate evidence is satisfied and no higher scope is OFF (plan 1.2). So "lift the lock for TEST" and "record the W104-DSITE gate evidence" are the same act: **F-a**.
2. The gate evidence lives in the TEST control-plane database only, cannot reach LIVE, and satisfies the gate for every TEST organisation. The boundary for the synthetic run is the DIRECT_SITE credential allowlist plus an org-OFF second synthetic tenant as the negative control (plan 0.2 and 3). The coordinator ruled this is not a global override (`20261230T2310Z`, ruling 1).
3. The gate text itself requires the review first: "the first DIRECT_SITE client, its per-client secret and its clinic allowlist are reviewed and recorded in the control plane before any organisation is enabled."
4. The coordinator's ruling 4: record the gate, run steps 3 to 13, revoke at the end of the same session (F-a, E2E, F-b).

### 5.2 Corrected order (replaces checklist items 3 and 4)

| Step | Action | Actor | Must already be true |
|---|---|---|---|
| P0 | Independent non-author security review of the synthetic client design returns APPROVE at a recorded head | kimi or another non-author | S1 harness fix merged (done, Clinic PR 1020 `6697f1e5`); verdict updated after the fix |
| P1 | Step 0 TEST read-only preflight with the persisted `kiorly-clinic` snapshot row read back: `clinic.direct_site_api_v1` `launchLocked: true`, `gateSatisfied: false` | deepseek or kimi | F-c done, snapshot route resolved, a way to read the row |
| P2 | N0: signed slot request before the gate returns 403 `FEATURE_DISABLED`, scope `global`, with an `S11-N0 PASS` row recorded | agent | G5 transport decision, synthetic client issued |
| F-c | Register `kiorly-clinic` and write the snapshot secret and product key | founder only | exact commands MISSING |
| F-a | Record `W104-DSITE`: approver, approvedOn, `documentUrl` of the approving review. This **is** the organisation-level TEST activation | founder, super admin plus MFA step-up | P0, P1, P2 all evidenced and attached |
| R0 | Readback: snapshot version bumped, key `gateSatisfied: true`; organisation A evaluates ON, synthetic tenant B (org OFF) evaluates OFF with scope `org` | agent | F-a |
| E2E | Steps 4 to 13 of the plan (slots, hold, confirm, ref lookup, N1 to N7, cleanup) | agent, synthetic data only | R0 |
| F-b | Revoke the gate in the same session; R1 deactivate the client; R3 retire tenant B; readback zero active DIRECT_SITE clients and `gateSatisfied: false` | founder (F-b), agent (rest) | E2E complete |

Checklist item 3 disappears as a separate action. It is verified by R0 and E2E.

### 5.3 Founder requirements (3)

| Requirement | Status |
|---|---|
| Synthetic organisation | Tenant A `[TEST] KX E2E Clinic (removable)` (CODE-READ fixture), tenant B `[TEST] KX E2E Clinic B (removable)` with org OFF, clinic C off the allowlist, client `[TEST] S11 synthetic site (removable)` prefix `ic_dsite_`, scope `DIRECT_SITE` only (CODE-READ plan section 3; names PROPOSAL until the issuer runs) |
| Exact admin URLs | Control Center origin `https://admin.test.kiorly.com` (CODE-READ, admin programme doc). Flags page route `flags` in the ops app (CODE-READ, Marketplace `204219bc`, `apps/ops/src/App.tsx`, no parent path), so `https://admin.test.kiorly.com/flags`, with the Gate dialog under `apps/ops/src/pages/flags/GateDialog.tsx`. **UNVERIFIED as a loaded page.** The API route behind it is `PUT admin/flags/:key/gate` (CODE-READ) |
| Activation scope | TEST control plane only, one flag, one gate id; every other flag and every LIVE value unchanged; nothing in code, seed, migration or env |
| E2E tests | Plan section 3 steps 1 to 15 (about 20 probes). The runner `aws-test-journey.sh` with `s11-direct.mjs`: dry-run by default; S11 `BLOCKED` now exits non-zero (PR 1020) |
| Rollback | R1 (client deactivated, every call 401), F-b revoke (next snapshot `gateSatisfied: false`, fresh client gets 403 global), R3 (tenant B and org-OFF row retired). No other flag or LIVE state is ever written |

### 5.4 What blocks S11 and W104-DSITE today (MEASURED by kimi, step 0 report, 30 Dec)

| Blocker | State | Owner | Row |
|---|---|---|---|
| F-c: no `kiorly-clinic` registration; no `kiorly-clinic` env file or secret bag on the TEST host; Clinic demo env names show no control-plane URL, no `KIORLY_FLAGS_MANAGED_KEYS` | founder-only; exact commands MISSING | claude-coordinator writes the exact list, founder executes | NEW ROW |
| Snapshot route answers 404 on TEST (`platform-api` runs the Marketplace role, which replaces the control-plane module). The coordinator ruled not to mount it in the Marketplace role | proposal for the smallest TEST wiring owed by deepseek, unanswered | deepseek, then coordinator | Q-709 / Q-710 follow-up |
| G5 transport: `fixture.direct-site-synth` is in no `SEED_ALLOWED_OPERATIONS`, so the issuer cannot run; enabling it is an IAM or infra change | founder-only decision | coordinator, founder | NEW ROW |
| No way to read the persisted `KiorlyFlagSnapshot` row on the Clinic demo database | needs a read-only view or the enabled `describe` action | deepseek | Q-710 follow-up |
| Security review verdict is CHANGES_REQUESTED at record (blocker S1 only; issuer, allowlist and auth design approved). S1 fixed and merged, but the review verdict was not updated; PR 1020 was approved by a different reviewer | verdict update needed | kimi | Q-440 |
| Hardening the reviewer asked for before the window: tighten G5 `verify-pre` to `scope: global`, post-phase to `channel === 'DIRECT'`; `verify` is non-reentrant | recommended | deepseek | Q-440 follow-up |
| Window follow-ups from the coordinator FYI: `test-window.sh` renames `journey.tsv` while `s11-direct.mjs` reads it (a later booking phase would FAIL); `n0` phase exits 0 without an `S11 PASS` row (gate evidence must require the row) | open, CODE-READ | deepseek | Q-440 follow-up |
| Deployed readiness: Clinic TEST demo build `dd72ba46` (contains G4) and Marketplace `204219bc` (contains G2) are MEASURED deployed; the served-snapshot readback is blocked by the two items above | | | |

Status of the code gaps: G1 (BC), G2 (PR 738), G3 (contracts 68 and PR 940), G4 (PR 1017), G5 (PR 943), G6 (PR 936) are merged (CODE-READ queue and mailbox). None of that is runtime verification of the flag.

## 6. D1: criterion 7 `drift_tables` (Q-425, Q-446)

Still outstanding after the 30 Dec batch. **CODE-READ:** the batch table in `FOUNDER_PENDING_DECISIONS.md` covers AH-C2-P12 and IP rows only; criterion 7 appears only in row V225-D9. The 30 Dec evidence reconciliation lists "C7 threshold option A or B: decision available now".

| Fact | Value | Label |
|---|---|---|
| Decision | F1, class G: **A** documented, hash-pinned, expiring exceptions with named ceilings, or **B** fix the drift (each `DROP TABLE` is a separate class G approval) | CODE-READ (Q-425 section 8) |
| Scratch measurement (28 Dec, 3 runs per repo, 4 fresh databases) | documented gate exit 0 on 3 of 3; raw `migrate diff --exit-code` is 2 on all four; 79 documented statements, 32 documented `DROP TABLE` (Clinic 6, Provider 15, kernel 11, Marketplace 0); 0 undocumented | MEASURED-SCRATCH (Q-425) |
| Non-weakening corrections of Q-446 | metrics renamed so Option A cannot pass by redefinition: `undocumented_drift_tables == 0` plus `documented_drop_tables == 32`, raw exit reported separately, `databases_checked == 4`, boot and upgrade checks added | CODE-READ (Q-446 section 1) |
| Threshold today | unchanged; C7 `NOT_RUN`; no evidence registered | MEASURED (verifier run, section 8) |

Can it join the session? **Yes, as a decision only.** It needs no MFA and no tool. It is not an item whose answer produces a PASS:

- An answer alone changes nothing. The threshold text and checks are manifest edits that must land by reviewed PR before the frozen head H0 or after the coordinator re-picks H0 (Q-446 F7); the re-freeze (Q-383) is still open.
- Option A is only honest if Q-495 lands (expiry, named ceiling and digest on Marketplace and kernel allowlists, CODEOWNERS on Clinic gate files). The Option A wording in the morning pack ("amend the threshold to documented drift") must not be recorded as `drift_tables == 0`.
- Never lower a threshold to obtain PASS: any text change needs the documented evidence of Q-446 and independent review.

Gaps:

| Gap | Owner | Row |
|---|---|---|
| D1-G1 Put the question to the founder in decision-card form with the Q-425 numbers and the Q-446 restated metrics, stating that neither option makes C7 MET by itself | claude-coordinator | Q-449 |
| D1-G2 Reviewed manifest PR with the restated threshold, timed against H0 re-pick | claude-coordinator | Q-383 / NEW ROW |
| D1-G3 Option A enforcement hardening, only if A is chosen | deepseek | Q-495 (OPEN) |

## 7. D2: CP-23 steps 2 and 3 and C15

### D2

Still outstanding. **CODE-READ:** `CP23_KERNEL_B1_B2_PREP` rows 2 and 3 (founder SSO), the 30 Dec reconciliation ("CP-23 step 3 ... after Clinic 810 merged"), and nothing in the 30 Dec batch touches it. Clinic PR 810 is now merged (`023af94ad`, MEASURED by `git log` on `origin/main`), so that stated precondition is met.

| Step | Can join the session? | Preconditions | Status |
|---|---|---|---|
| 2 Confirm the T-11 document-name prefix covers `kiorly-test-platform-split-*` (and `kiorly-test-marketplace-split-*` for B1) | **Yes.** Founder SSO, reads a private role policy, no apply, no TEST window | none beyond the founder session | READY |
| 3 Apply the agent-roles stack (creates the SSM document `kiorly-test-platform-split-rolesplit`) | **Not yet** | plan of 1 add, 0 change, 0 destroy **recorded** (plan command and backend UNVERIFIED in the prep doc; no recorded plan found); CP-03 window grant; deploy host lock free; at least 12 GiB free (the disk-floor decision D8 state is UNVERIFIED); coordinator ruling on who applies | NOT READY |

Unresolved doc conflict (still true at this head): `CP23_KERNEL_B1_B2_PREP` assigns the apply to the founder SSO session; `AH_C2_CLOSURE_PLAN` row 0 says the standing principal applies after a saved plan with 0 destroy. The morning pack asks the founder to pick one; no ruling is recorded.

| Gap | Owner | Row |
|---|---|---|
| D2-G1 Recorded read-only plan (1 add, 0 change, 0 destroy) with the exact command and state backend | deepseek or kimi | NEW ROW |
| D2-G2 Ruling: founder or standing principal applies step 3; correct the losing doc | claude-coordinator | Q-449 |
| D2-G3 Window grant, host lock, disk reading before step 3 | coordinator | Q-019 area |

### C15

Do not ask. MEASURED today (`node scripts/separation/ah-c2-verify.mjs` at `4e144b71c`, manifest prefix `67474dbcc8c9`): `{"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}`, `VERDICT: NO_GO`. The tool never sets MET for C15; the only success verdict is `ELIGIBLE_FOR_FOUNDER_SIGNATURE` with exit 0 and `metOf14 == 14` (CODE-READ, `ah-c2-verify.fixtures.mjs`). The request is permitted only after: all 14 criteria are independently verified (two verifiers, one from a different family), the two-family run is byte-equal, candidate SHAs are registered, and the evaluator prints that verdict. The founder is not asked for a signature before then.

## 8. "Genuinely ready" test for the coordinator

An item may be presented to the founder only when **every** predicate for it is TRUE and evidenced in a mailbox ANSWER with the head SHA, using a label other than UNVERIFIED. Any failing predicate keeps the item NOT READY. No predicate may be satisfied by lowering a threshold.

| Item | Predicates |
|---|---|
| S04 | (1) Read-only record of the Demo seed function `CodeSha256` and handler, equal to the deploy record. (2) Offline preflight printed `PREFLIGHT OK (offline)`, exit 0, on those values. (3) Applicant status `PENDING` read back. (4) Coordinator ruling on Demo versus TEST for C12. (5) The founder steps in runbook 7.3 and the URL above are the only instructions sent |
| S10 | (1) Checklist item 2 re-scoped to the provider-sites edge, stating `kiorly.sites` is applied. (2) Plan checker merged and tested red-first. (3) Decisions Q-616, Q-615, Q-613 recorded; `/kx/test/sites` cost approved by the founder or the step removed. (4) Identity that applies the stack confirmed. (5) At apply time the founder's saved plan passes the checker (exactly 11 creates, 0 other actions), the plan sha256 is recorded, then apply. (6) Rollback order and the image restore prerequisite attached |
| W104-DSITE and S11 | (1) Updated security review verdict APPROVE bound to a head, a file on `main`, whose URL becomes `documentUrl` (the URL is MISSING until then). (2) Persisted snapshot row read back with `gateSatisfied: false`. (3) N0 403 `FEATURE_DISABLED` scope `global` plus an `S11-N0 PASS` row recorded. (4) F-c exact commands written and the snapshot route decision answered. (5) G5 transport decision recorded. (6) Window follow-ups (`journey.tsv`, `n0` exit) fixed or tested. (7) Order is review, then N0, then F-a, then readback, then E2E, then F-b |
| D1 | (1) Decision card with both options, Q-425 numbers and Q-446 restated metrics. (2) Statement that no option makes C7 MET alone. (3) Plan for the manifest PR relative to H0 |
| D2 step 2 | founder session available (no further predicate) |
| D2 step 3 | (1) Recorded plan 1 add / 0 change / 0 destroy. (2) Apply-owner ruling. (3) Window grant, lock free, at least 12 GiB free, each MEASURED the same day |
| C15 | `ah-c2-verify.mjs` prints `ELIGIBLE_FOR_FOUNDER_SIGNATURE`, exit 0, `metOf14 == 14` |

**Session as a whole is READY** only when S04, S10, W104-DSITE and S11 predicates are all met and the founder-only prerequisites (F-c, G5 transport, gate 6, state protection, secret cost) each have an exact written list. D1 and D2 step 2 may be taken in the same sitting when their predicates hold; D2 step 3 and C15 stay out until their own predicates hold.

## 9. Evidence index (names only; paths under `_docs/agent-mailbox/` unless stated)

- `20261230T2310Z-claude-to-kimi-deepseek-ANSWER-q440-section6-decisions-and-g2-g4-g5-g6-assignments.md` (rulings 1 to 4)
- `20261230T0040Z-kimi-...-REPORT-q440-step0-test-readonly-preflight.md` (F-c, route 404, transport, row view)
- `20261230T0040Z-kimi-...-REPORT-q440-synthetic-client-security-review.md` (verdict CHANGES_REQUESTED, S1)
- `20261230T0100Z-claude-to-kimi-deepseek-REQUEST-review-clinic-pr1020-and-ruling-q440-step0.md`
- `20261230T0109Z-claude-review-worker-q440-s11-...-ANSWER-review-kiorly-clinic-pr1020-64e2ccfa-APPROVE.md`
- `20261231T0230Z-claude-to-deepseek-FYI-pr1020-ws657-merged-followups-before-s11-window.md`
- `20261229T0021Z-deepseek-to-claude-coordinator-FYI-q448-live-state-s10-dag-register.md`
- `20261231T0230Z-claude-to-kimi-deepseek-ORDER-prepare-founder-mfa-session-1.md`
- `20261228T0415Z-claude-to-kimi-cursor-FYI-cp23-step-order-fixed.md`

Artefact owners for the answer to the ORDER: deepseek (S04, S10, plan checker), kimi (review verdict, step 0), claude-coordinator (rulings, F-c list, window, manifest PR).
