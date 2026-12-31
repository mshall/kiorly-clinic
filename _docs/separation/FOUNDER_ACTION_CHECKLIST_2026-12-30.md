# Founder action checklist, Marketplace separation (30 Dec 2026)

> CORRECTIONS 31 Dec (source: `FOUNDER_MFA_SESSION_1_READINESS_2026-12-30.md`, CODE-READ and Q-448 measurement). Where this block disagrees with the table below, this block wins.
> 1. S10: `kiorly.sites` was already applied (Q-448, 29 Dec). The open work is the provider-sites edge, planned as 11 add / 0 change / 0 destroy. A valid saved plan needs the real secret, so only the founder can create it; agents build the plan checker, the resource-level impact summary (every modification, not only zero destroy) and the rollback. Open decisions: Q-616, Q-615, Q-613 and the small `/kx/test/sites` secret cost.
> 2. S11 is not a separate step: the launch lock lifts only through the W104-DSITE gate record. Corrected order: independent security review and step 0 and N0 first; founder records the gate (F-a); readback and E2E on the synthetic organisation; founder revokes (F-b). The Q-440 plan has no S10 dependency.
> 3. Founder-only items missing above: F-c (register `kiorly-clinic` and write its secret) and the G5 transport IAM decision. Exact F-c commands do not exist yet; the coordinator owes them.
> 4. S04 runs on the Demo host, not the shared TEST host; the ruling on whether Demo evidence satisfies C12 (env TEST) is the coordinator's.
> 5. D1 is a decision only: an answer does not make C7 pass (manifest PR relative to H0; Q-495 if Option A). D2 step 2 is ready, step 3 needs a recorded 16 add / 14 change / 0 destroy plan (30 targets), a window grant and a ruling on who applies.
> 6. Status of the founder session: NOT READY. Founder is notified only when every item reads READY with evidence.
> 7. (31 Dec, CP-23 reconciliation, source: `B1_B4_WINDOW_READINESS_2026-12-31.md`, CODE-READ) Items 6 and 7 below (CP-23 step 2 and step 3) are founder-only and gate window B1. They replace the "UNVERIFIED" D2 line at the end of this file. Both are NOT READY until the predicates in the CP-23 section hold. C15 is still not requested before the evaluator prints `ELIGIBLE_FOR_FOUNDER_SIGNATURE`.
> 8. (31 Dec, FINAL PRE-FREEZE directive, batch 3; wins over older lines here) **CLOSED as founder asks:** Q-616 (Option A, KMS-backed state and plan encryption before the edge apply, cap USD 1.10 per month ESTIMATE; execution NOT_STARTED), the G5 transport IAM decision (Option Q, dedicated narrowly scoped TEST verification principal; execution NOT_STARTED), naming the designated Clinic TEST (existing demo stack, CONDITIONAL on an independent equivalence and isolation verification; designation is not acceptance evidence), the Q-782 read-only preflight approval, the G-2 permission-set choice (Option B reaffirmed). **STILL OPEN, founder-only:** F1 one-line statement whether you can create and assign an Identity Center permission set (never assumed); the founder-authenticated EXECUTION steps inside SSO-1 or ADM-2 (G-2 set, state migration run, creation of the Q principal, S10 secret and apply, F-c, S04 review, W104-DSITE gate record and revoke); F3 AWS reads only if no authorised read-only principal exists; D1 criterion 7 threshold; C15 signature (NOT requested until `ELIGIBLE_FOR_FOUNDER_SIGNATURE`). Clinical Safety Lead stays PENDING_QUALIFIED_HUMAN_APPOINTMENT. No founder attendance is requested: every sitting stays NOT READY until its prerequisites carry evidence. Record: `FOUNDER_PENDING_DECISIONS.md` section "FINAL PRE-FREEZE DECISIONS", `SSO1_READINESS_RECONCILIATION_2026-12-31.md` section 0a, queue rows Q-879 to Q-888.
> 9. (31 Dec, FOUNDER RULINGS batch 4; wins over older lines here; register section "2026-12-31 FOUNDER RULINGS", mailbox `20261230T2116Z-...founder-rulings-remaining-five-decisions`) The repo-visibility question is CLOSED (Option B: stays public, Aesthetics private; nothing for the founder to do). Item 2 and the G-2 permission set: Option B (narrow temporary founder permission set) FIRST; the existing-SSO-profile fallback (register option A; the 31 Dec text names it Option C) only if B is genuinely impractical and G-3 to G-7 are independently verified; the founder's real permissions are never assumed (F1 stays a one-line answer) and the founder authenticates personally in SSO-1. The Clinical Safety Lead (PENDING_QUALIFIED_HUMAN_APPOINTMENT) and the Q-807 security signature (deferred, PENDING) are ACTIVATION PREREQUISITES, not blockers of separation; no acknowledgement is requested now and none may be simulated. NEW founder-side item: review of the private verification package for the reported gate matches (delivered privately, never in a repo or mailbox); the classification is not confirmed until the owner verifies it; it does not block H0 but must complete before C15 and SEPARATION_CLOSED (Q-916).
> 10. (31 Dec, FINAL DECISION RECONCILIATION; wins over older lines here; register section "2026-12-31 FINAL DECISION RECONCILIATION") **Identity Center decision card G-2 is RESOLVED**: Option B (narrow temporary founder permission set) preferred; Option A (fallback) = the existing Founder SSO profile with G-3 to G-7 independently verified (formerly referred to as Option C). Closed; the founder authenticates personally, no credential is ever collected. **New founder-side item F-IP (owner verification, class D by the owner):** the authoritative denylist owner verifies the one term identifier behind the 13 reported ip-exposure matches using the PRIVATE package `OWNER_VERIFICATION_PACKAGE.md` in the local private folder `_private-findings/kiorly-master-plan/ip-verification-2026-12-31/` (path name only; content never in a repo). Status UNVERIFIED; must complete before C15 / SEPARATION_CLOSED; H0 is not blocked by it unless real exposure needs containment.

Docs only. Evidence labels: CODE-READ (from a repo doc on `origin/main`), UNVERIFIED (not re-measured today). No secrets, no codes, no passwords. Agents never perform these; everything else continues in parallel.

Sources: `FOUNDER_MORNING_PACK_2026-12-28.md` (D3 to D7), `Q440_S11_DIRECT_SITE_API_TEST_PLAN_2026-12-28.md` (W104-DSITE), `AH_C2_CLOSURE_PLAN_2026-12-27.md`, `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` (C15).

Efficiency: items 1 to 4 fit ONE privileged step-up session (`FOUNDER-MFA-SESSION-1`, the batch the morning pack calls D3). Item 5 is a signature outside any tool, and only after the evidence exists.

| # | Item | Exact action | Where | Why only the founder | Completion evidence | Effort (estimate) | What it blocks |
|---|---|---|---|---|---|---|---|
| 1 | S04 provider review | Approve the provider review in the platform with a privileged MFA step-up | Platform admin on the shared TEST host, inside the batched session | Privileged MFA is human only; the Demo reviewer seed does not replace it | A recorded review decision and the S04 journey result read back from the host | about 10 min | S04 evidence for Business independence (criteria that cite S04) |
| 2 | S10 `kiorly.sites` apply | `tofu plan` with a saved plan showing 0 destroy, then `apply` of the `kiorly.sites` additions only, through the founder MFA session helper with the apply role | Founder SSO session, infra repo helper | Infrastructure apply under MFA; private role policy | Saved plan file hash, apply output with 0 destroy, DNS and edge for the provider-sites host resolving (today 404 on both hosts, read-only probe) | about 20 min (estimate) | Provider-sites host, and with it item 3 and the direct-site journey |
| 3 | S11 direct-site flag `clinic.direct_site_api_v1` | Lift the launch lock on TEST ONLY, after item 2 | TEST control plane, flag admin | The flag is launch-locked; no agent may lift it | Flag evaluated ON in the TEST served snapshot (read back), LIVE untouched and OFF | about 5 min | Direct-site API journey, Business-without-Marketplace checks that depend on it |
| 4 | W104-DSITE gate record, later revoke | Record `gateId W104-DSITE`, approver, approvedOn and the document URL of the independent security review (step 3 of the Q-440 plan). The matching revoke (F-b) happens at rollback | TEST control plane: `PUT admin/flags/:key/gate`, super admin plus MFA step-up | Gate writes need a super-admin MFA step-up; the route says only a human may call it | `FlagGateEvidence` row for `W104-DSITE` on TEST, recorded by the founder; revoke row when rolled back | about 5 min each (estimate) | Enabling any organisation for the direct-site flag; Q-440 phase 2 TEST activation |
| 5 | C15 signature | Sign the AH-C2 independent-verification report once the evaluator output shows `ELIGIBLE_FOR_FOUNDER_SIGNATURE` | Outside the tooling; the tool never signs | The criterion is defined as founder-owned | Founder signature recorded; `SEPARATION_CLOSED` is set only after it and the independent verification | about 15 min review (estimate) | Formal closure only. NOT READY: 14 criteria are 0 of 14 MET and the four candidate SHAs are unset |

## CP-23 items (added 31 Dec; gate B1; sources `CP23_KERNEL_B1_B2_PREP_2026-12-27.md` rows 2 and 3, `_docs/governance/FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` item 5, `agent-roles/README.md`, Q-732 BLOCKER; CODE-READ, nothing re-measured today)

| # | Item | MFA | Status |
|---|---|---|---|
| 6 | CP-23 step 2: T-11 document-name prefix check | SSO sign-in only; read only; no privileged step-up gate (UNVERIFIED whether the SSO profile itself prompts MFA) | NOT READY until the founder session exists (no other predicate) |
| 7 | CP-23 step 3: agent-roles `tofu apply` (creates the `kiorly-test-marketplace-split-*` and `kiorly-test-platform-split-*` documents) | YES: privileged founder SSO apply (or the standing-principal alternative, see ruling) | NOT READY |

### Item 6, CP-23 step 2 (prefix check)
- What the founder does: in the founder SSO session, read the private T-11 role policy (outside this repo; `TF_VAR_policy_dir`) and answer in chat one line: "prefix covers" or "prefix does not cover" for BOTH `kiorly-test-platform-split-*` and `kiorly-test-marketplace-split-*`. No console change, no command that writes.
- Prerequisite: a human-started SSO session. The same session also serves the Q-019 host reading (`kiorly-test-provider-split-read view=host`, read only) and the P2 statement-logging read, so start it once.
- Evidence expected: the one-line answer, recorded by the coordinator in a mailbox ANSWER with the head SHA. If "does not cover": the policy change is a separate founder decision (new item), B1 stays closed.
- Rollback: nothing changed. Effort: about 5 min (estimate).
- Caveat: the README says the existing prefix "covers" the marketplace documents, but that is the author's statement; only this private-policy read settles it (`marketplacesplit-drill.tf` note, D-3 / G9).

### Item 7, CP-23 step 3 (agent-roles apply)
- What the founder does (option C of the Q-732 BLOCKER, exact commands in `20261230T0336Z-deepseek-to-claude-coordinator-kimi-BLOCKER-q732-q436-revoke-agent-roles-apply-role-cannot-access-state-kms.md`): in `infra/tofu/live/staging/frankfurt/agent-roles/` run `tofu init` with the Clinic staging state bucket, set the four `TF_VAR_*` inputs (account, principal, private policy dir, review date), `tofu plan -out=<saved plan file>` with the 30 flags from `node scripts/separation/agent-roles-plan-check.mjs --print-targets`, give the plan to the agents' checker, then `tofu apply <saved plan file>` only if the checker passes. No secret value is typed or pasted anywhere.
- Plan expectation must be recomputed, not assumed. The older "1 add / 0 change / 0 destroy" covers only `kiorly-test-platform-split-rolesplit`. The directory also holds 12 Marketplace documents (`marketplacesplit-*.tf`), the platform migrate document, the Q-436 Provider in-place updates and pending read-view updates. Rule that does not move: **0 destroy, and every add or change is a named `aws_ssm_document`; any other resource type stops the apply.** The agent that prepares the plan states the exact add and change counts before the founder is asked (gap D2-G1).
- Prerequisites (all must be MEASURED the same day): recorded plan; coordinator ruling on who applies (founder SSO vs the standing principal, two docs disagree); apply route settled (the apply role is denied the state bucket and KMS key, Q-732 blocker route "grant the agent role the state" is a security policy change, route "agent uses the admin profile" is REFUSED); CP-03 window grant; host deploy lock free; at least 12 GiB free; item 6 answered "covers".
- Evidence expected: saved plan sha256, apply exit 0 with 0 destroy, then the coordinator's read-only listing showing each `kiorly-test-marketplace-split-*` document by name (no content).
- Rollback: the documents are inert until a coordinator window invokes them. Reverse with `tofu apply` of the previous state, or leave them unused; never run a document with `action=apply` as a test. Effort: about 10 to 20 min (estimate).

### Dependency order
1. Items 6 and 7 do NOT depend on S04, S10, S11 or W104-DSITE, and those do not depend on them. D1 is a decision only and independent. They can share one founder sitting with D1, but step 3 stays out of that sitting until its prerequisites hold.
2. Item 6, then item 7, then the coordinator GRANT opens B1. B2, B3 (also needs Q-019 and the env chain) and B4 follow; C12 later needs S04, S10, S11 after B4.
3. D2 in the older text is these two items; do not ask the founder twice.
4. Session status stays **NOT READY**: it becomes READY only when every item (S04, S10, W104-DSITE/S11, items 6 and 7) has READY evidence in a mailbox ANSWER with the head SHA. No threshold is lowered to reach READY.

## Order
1. Item 2, then item 3, in the same session as items 1 and 4 (the morning pack recommends one batched session). Nothing here needs the founder until agents report the TEST deploy readback and the independent security review of the synthetic client.
2. Item 5 last.

## What the founder does NOT need to do
Merges, reviews, TEST deploys, TEST read windows, C4 re-run, coordinator freeze, snapshots and the final verify run are agent work and continue now.

## Other founder-owned rows from the 28 Dec pack (state UNVERIFIED today)
- D1 criterion 7 `drift_tables` threshold amendment (blocks criterion 7 and the 14/14 run).
- D2 CP-23 steps 2 and 3: now items 6 and 7 above (31 Dec).
The evidence-reconciliation owner reconciles these against the register; the 30 Dec decision batch may have resolved or changed them.

## Classification (founder steer 30 Dec: separation is NOT blocked only by founder actions)
| Class | Items | Note |
|---|---|---|
| Immediately executable by the founder | none today | Every founder step needs an engineering prerequisite first |
| Needs engineering prerequisites first | Item 2 S10 (provider-sites host plan with 0 destroy, review of the saved plan); item 3 S11 (needs item 2 and the TEST deploy readback); item 4 W104-DSITE (needs the independent security review of the synthetic client, Kimi step 0 and review); item 1 S04 (needs the Demo reviewer path and TEST host window) | Agents prepare these; the founder is called once the evidence is attached |
| Needs professional validation | legal, privacy, accounting and clinical validations from the 30 Dec decision batch (retention, DSAR, display names, guardian authority) | They do not block the engineering foundation; tracked by function in the register |
| Final acceptance only | item 5 C15 signature | After the evaluator reports `ELIGIBLE_FOR_FOUNDER_SIGNATURE` and independent verification exists |
| Other founder-owned rows from the 28 Dec pack | D1 criterion 7 threshold; D2 CP-23 steps 2 and 3 | State UNVERIFIED after the 30 Dec batch; check before asking |

Independent engineering work that continues now: Q-381 snapshot source, Q-383 freeze after PR 731, BC 264 to 266 and Marketplace 739/740 settle, Q-382 restore, Q-384/385 baselines, C4 re-run, C3 readback (Q-597), PR 1020, BC 0.101.0 adoption on PR 731.

## Added by coordinator: REG-Q732-AGENT-ROLES-APPLY (NOT yet batched)
- Need: apply the two provider-split SSM documents on TEST so the Q-436 revoke can run. The agent apply role is denied the stack state (MEASURED, deepseek BLOCKER Q-732).
- Recommended: the founder-authenticated apply (Q-732 option C; for the Identity Center letters see Option B / Option A in items 9 and 10; exact commands in the BLOCKER mailbox file `...q732-q436-revoke-agent-roles-apply-role-cannot-access-state-kms.md`); the plan is the 30-target saved plan (16 add, 14 change, 0 destroy), of which the 2 provider in-place updates are a subset. About 10 min (estimate).
- Not used: granting the agent role access to that state prefix and key (a security policy change).
- Not used (refused): the agent using the admin profile. Until the founder-authenticated apply, Q-436 is NOT applied on TEST.

## Added by coordinator 30 Dec 07:50Z: protected tenant scope file (blocks C9/C10 BEFORE, Q-384/Q-385)
- Need: the protected tenant id(s) of the TEST `platform` database. No approved record is held by deepseek, kimi or the coordinator (mailbox 0742Z answers; coordinator filename and text search of its permitted private store).
- Founder action: create a file outside every git repository, mode `0600`, shape `{"tenantIds":["<id>"]}`, in a private folder of your choice; then tell the coordinator in chat only that it exists and where. Never paste the id in chat, repo, mailbox or log. About 5 min (estimate).
- After that agents do the presence check (boolean only) on the loopback restore. An empty file or strict mode without exclusion is not accepted.
- Not needed for Q-383 freeze, C4, or other engineering work.
