# Founder action checklist, Marketplace separation (30 Dec 2026)

> CORRECTIONS 31 Dec (source: `FOUNDER_MFA_SESSION_1_READINESS_2026-12-30.md`, CODE-READ and Q-448 measurement). Where this block disagrees with the table below, this block wins.
> 1. S10: `kiorly.sites` was already applied (Q-448, 29 Dec). The open work is the provider-sites edge, planned as 11 add / 0 change / 0 destroy. A valid saved plan needs the real secret, so only the founder can create it; agents build the plan checker, the resource-level impact summary (every modification, not only zero destroy) and the rollback. Open decisions: Q-616, Q-615, Q-613 and the small `/kx/test/sites` secret cost.
> 2. S11 is not a separate step: the launch lock lifts only through the W104-DSITE gate record. Corrected order: independent security review and step 0 and N0 first; founder records the gate (F-a); readback and E2E on the synthetic organisation; founder revokes (F-b). The Q-440 plan has no S10 dependency.
> 3. Founder-only items missing above: F-c (register `kiorly-clinic` and write its secret) and the G5 transport IAM decision. Exact F-c commands do not exist yet; the coordinator owes them.
> 4. S04 runs on the Demo host, not the shared TEST host; the ruling on whether Demo evidence satisfies C12 (env TEST) is the coordinator's.
> 5. D1 is a decision only: an answer does not make C7 pass (manifest PR relative to H0; Q-495 if Option A). D2 step 2 is ready, step 3 needs a recorded 1 add / 0 change / 0 destroy plan, a window grant and a ruling on who applies.
> 6. Status of the founder session: NOT READY. Founder is notified only when every item reads READY with evidence.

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

## Order
1. Item 2, then item 3, in the same session as items 1 and 4 (the morning pack recommends one batched session). Nothing here needs the founder until agents report the TEST deploy readback and the independent security review of the synthetic client.
2. Item 5 last.

## What the founder does NOT need to do
Merges, reviews, TEST deploys, TEST read windows, C4 re-run, coordinator freeze, snapshots and the final verify run are agent work and continue now.

## Other founder-owned rows from the 28 Dec pack (state UNVERIFIED today)
- D1 criterion 7 `drift_tables` threshold amendment (blocks criterion 7 and the 14/14 run).
- D2 CP-23 steps 2 and 3 (T-11 prefix confirmation; agent-roles apply).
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
- Recommended: founder runs option C (exact commands in the BLOCKER mailbox file `...q732-q436-revoke-agent-roles-apply-role-cannot-access-state-kms.md`); plan must show exactly 2 in-place updates. About 10 min (estimate).
- Alternative: option A, grant the role access to that state prefix and key (security policy change).
- Refused: option B (agent using the admin profile). Until then Q-436 is NOT applied on TEST.

## Added by coordinator 30 Dec 07:50Z: protected tenant scope file (blocks C9/C10 BEFORE, Q-384/Q-385)
- Need: the protected tenant id(s) of the TEST `platform` database. No approved record is held by deepseek, kimi or the coordinator (mailbox 0742Z answers; coordinator filename and text search of its permitted private store).
- Founder action: create a file outside every git repository, mode `0600`, shape `{"tenantIds":["<id>"]}`, in a private folder of your choice; then tell the coordinator in chat only that it exists and where. Never paste the id in chat, repo, mailbox or log. About 5 min (estimate).
- After that agents do the presence check (boolean only) on the loopback restore. An empty file or strict mode without exclusion is not accepted.
- Not needed for Q-383 freeze, C4, or other engineering work.
