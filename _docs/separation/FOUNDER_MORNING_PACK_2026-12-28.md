# Founder morning decision pack, Marketplace separation (28 Dec 2026)

Docs only. Evidence labels: MEASURED (command run in this session), CODE-READ (read from a repo doc), UNVERIFIED. No secrets, no private-product names.

## 1. Status

| Item | Value | Label |
|---|---|---|
| Merged today | Marketplace 682 `8fda94f5`; backend-components 229 `ac187416`; provider-services 66 `f30ce415`, 192 `b783030e`; Clinic 836 `e2dad903`, 833, 830 | as reported by the coordinator, UNVERIFIED here |
| Open Marketplace PRs | 5: 685 `af5e49ad`, 684 `f892769b`, 683 `95d77c63`, 679 `3a4506bb`, 581 `5588c0c2` | MEASURED (`gh pr list`) |
| Open Clinic PRs | 4: 835 `8b097f0f`, 834 `3147b208`, 832 `53860c90`, 810 `54beac32` | MEASURED |
| Open backend-components PRs | 3: 228 `7b58bea9`, 177 `6143d075`, 141 `b49ae253` | MEASURED |
| Open provider-services PRs | 0 | MEASURED |

## 2. AH-C2 criteria

MEASURED: `node scripts/separation/ah-c2-verify.mjs` on `origin/main` `6aeb7611` (manifest `3c197c14e11b`).
Summary line: `{"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}`. Verdict `NO_GO`.
Note: the per-row listing shows C04 BLOCKED and the other 14 rows NOT_RUN, while the summary line says 13 NOT_RUN. The mismatch is unexplained (UNVERIFIED which is right). MET stays 0 either way.

## 3. Founder-only decisions

### D1. Criterion 7 threshold amendment [PENDING FOUNDER]
- ليه: criterion 7 (`drift_tables`) is not at 0. Clinic, Marketplace and the kernel still carry documented drift tables. The gate cannot pass until the rule or the data changes.
- الاختيارات: A) amend the threshold to documented drift with pinned ceilings (Clinic 20, Marketplace 1, kernel 24), and a tier-3 PR is needed. B) keep `drift_tables` at 0 and fix the drift (this also needs a tier-3 PR).
- توصيتي: **A**, with the ceilings pinned by hash and each one expiring by decision, so the list shrinks to zero (CODE-READ: `AH_C2_C7_LEDGER_ONLY_TABLES_DECISION_NOTE_2026-12-27.md`). B is cleaner but needs backup and restore rehearsal per table first.
- بيعطّل: criterion 7, and with it the `verify:closure` 14/14 run.

### D2. CP-23 step 2 and 3, T-11 prefix and agent-roles apply [PENDING FOUNDER]
- ليه: step 2 checks that the T-11 document-name prefix covers `kiorly-test-platform-split-*` (private role policy, not in the repo). Step 3 applies the agent-roles stack that creates `kiorly-test-platform-split-rolesplit`. Neither has been done.
- الاختيارات: A) the founder runs both in an SSO session. B) the standing principal applies step 3 (saved plan, 0 destroy), the founder only confirms the prefix in step 2.
- توصيتي: **B** if the plan shows 0 destroy and no role is created beyond the document. Step 2 stays founder-only because the policy is private.
- تنبيه: the two docs disagree. `CP23_KERNEL_B1_B2_PREP_2026-12-27.md` assigns the apply to the founder SSO session (owner F), while `AH_C2_CLOSURE_PLAN_2026-12-27.md` row 0 says the standing principal applies it (as in earlier waves). Pick one and the loser doc gets corrected (CODE-READ).
- بيعطّل: kernel B1 and B2, PR 835, the platform database split steps after step 3.

### D3. V8(b) and V12 step-up session batch [PENDING FOUNDER]
- ليه: Marketplace readers (care-hub, customer-success, month-end) and the Business web smoke with the Marketplace stopped need a privileged step-up session. V12 is PARTIAL, smoke NOT_RUN (CODE-READ).
- الاختيارات: A) one batched session now covering V8(b), V12, D4, D5 and D6. B) separate sessions per item.
- توصيتي: **A**, one session, exact action list prepared by the coordinator, no passwords or codes in chat.
- بيعطّل: P5 intensive gate V1 to V12 (currently 0 of 12 MET) and Business-without-Marketplace independence.

### D4. S04 provider review [PENDING FOUNDER]
- ليه: the provider review in the platform needs a privileged MFA session (human only).
- الاختيارات: A) approve inside the batched session of D3. B) defer.
- توصيتي: **A**.
- بيعطّل: S04 evidence for Business independence.

### D5. S10 `kiorly.sites` apply [PENDING FOUNDER]
- ليه: `tofu plan` then `apply` of the `kiorly.sites` additions only, through the founder MFA session helper with the apply role. Rollback is `tofu destroy -target` of the added resources.
- الاختيارات: A) apply in the D3 session after a saved plan with 0 destroy. B) wait.
- توصيتي: **A**.
- بيعطّل: provider-sites DNS and edge, and with it S11.

### D6. S11 flag `clinic.direct_site_api_v1` [PENDING FOUNDER]
- ليه: the flag is launch-locked and MFA-gated. TEST activation is approved, LIVE only after validated TEST evidence and only inside the authorised launch scope. Agents cannot lift it. Current state UNVERIFIED.
- الاختيارات: A) lift the lock for TEST in the D3 session once D5 is applied. B) keep it locked.
- توصيتي: **A**, TEST only. LIVE later on matching TEST evidence.
- بيعطّل: direct site API journey, Business-without-Marketplace checks that depend on it.

### D7. Criterion 15 signature [NOT READY]
- ليه: criterion 15 is the independent verification report. It is signed only after `verify:closure` shows 14/14 MET. Today it shows 0 MET.
- الاختيارات: A) sign after 14/14 and two independent verifiers (one from a different family). B) no signature, stay `NO_GO`.
- توصيتي: **A**, and do nothing today. Not a morning action.
- بيعطّل: the AH-C2 closure verdict `GO`.

### D8. Disk floor [PENDING FOUNDER]
- ليه: host free space is about 142 GiB (MEASURED `df -g`), below the 150 GiB floor. The TEST host +20 GB is approved but not applied (CODE-READ, UNVERIFIED current state). Data growth of the private local-only product's cache is that product's own session's call, not this programme's.
- الاختيارات: A) keep the floor at 150 GiB, clean finished worktrees and caches first, then apply the +20 GB on the TEST host. B) lower the floor temporarily with a recorded reason.
- توصيتي: **A**. Lowering a floor is a quality-control weakening and needs founder approval.
- بيعطّل: heavy local runs, and the `>= 12 GiB free` precondition of CP-23 step 3 on the TEST host.
