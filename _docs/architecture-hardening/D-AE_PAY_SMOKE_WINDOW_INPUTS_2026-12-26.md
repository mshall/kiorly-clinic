# D-AE Pay smoke on TEST: prepared window inputs (W334, 26 Dec 2026)

Status: PREPARED, NOT RUN. Nothing here changes a flag, a secret or a control plane. Authority: founder answer D-AE (register row), runbook `_docs/runbooks/PAY_SMOKE_TEST_WINDOW.md`. Mock PSP only, SIMULATED synthetic merchant, synthetic `loadtest-*` organisation and patient, no real payment, no production patient data. **Not authorisation for real-money processing. Care Hub launch lock unaffected.** One TEST window at a time; only the coordinator grants it.

## 1. Preconditions, checked against repo evidence (26 Dec 2026)
| # | Precondition | Evidence | Verdict |
|---|---|---|---|
| 1 | Runbook on Clinic main | `_docs/runbooks/PAY_SMOKE_TEST_WINDOW.md` | MET (CODE-READ) |
| 2 | **Smoke script on marketplace main** (`apps/api/scripts/pay-smoke-test.mjs`) | Not on marketplace `origin/main`. The runbook says "merged", but PR 538 (head `be1a68992f3f6f6ad340d2f651ff34530b0264db`) is **OPEN**, `UNSTABLE`: 26 checks success, 2 skipped, 7 without a conclusion when read; PR 535 was closed. The reusable `pay-load-http.mjs` and its int spec are on main | **NOT MET** (MEASURED via `gh`, 26 Dec 2026). Owner: W265. Needs: exact-head green merge of PR 538, then the window SHA is the merge commit |
| 3 | Dry run proven | Runbook states 12 rows NOT_RUN, verdict INCOMPLETE, exit 3 locally and in CI of the PR branch | MET on the PR branch (FIXTURE_TESTED, reported by W265; not re-run here) |
| 4 | Pay owner and marketplace on TEST at the window SHAs | Release train state not read here | UNVERIFIED: coordinator confirms at grant |
| 5 | Second approver for the synthetic merchant (maker-checker) | Runbook prerequisite | OPEN: coordinator names the second approver |
| 6 | TEST host free (W231 release train done, no other window) | Coordinator queue | OPEN: coordinator |

## 2. Synthetic fixtures (all created by the window owner, none by the script)
| Fixture | Value rule | Where |
|---|---|---|
| Synthetic merchant | SIMULATED merchant for organisation `loadtest-<tag>` in the in-force control plane (maker-checker change, second approver) | Pay control plane on TEST |
| Loadtest organisation | `loadtest-<tag>`; the script refuses any other | window request |
| Synthetic patient | Documented synthetic persona (phone-code sign-in, no MFA); bearer in `PAYSMOKE_PATIENT_TOKEN` | environment only, never chat or file |
| Mock PSP | The Pay owner's synthetic provider; the mock refuses non-synthetic merchants | Pay owner on TEST |
| Product key | `PAY_LOAD_PRODUCT_KEY_ID`, `PAY_LOAD_PRODUCT_SECRET` | environment only |
| Webhook secret | `PAY_LOAD_SYNTHETIC_SECRET` | environment only |
| Window id | `--window <id>` issued by the coordinator | grant |
| Idempotency keys | `loadtest-<runId>-*` (created by the script) | script |

## 3. `KX_PAY_ORCHESTRATION`: record, switch, restore
`KX_PAY_ORCHESTRATION` is a deploy environment key on the Pay owner and the marketplace processes (not a code flag, not a control-plane flag). The founder approved switching it ON for the window and **restoring the original state afterwards**.
1. **Before:** record the current value on both TEST services (read-only: the existing read-only TEST host status workflow, or the coordinator's release record). Write it into the evidence file as `original=<on|off|unset>` per service. If it cannot be read, the window does not start.
2. **Switch (coordinator release train, window start):** set `KX_PAY_ORCHESTRATION=true` on the two TEST services through the normal release, nothing else changed. Confirm with the read-only probe: row P1 must move from BLOCKED (`FEATURE_DISABLED`, key named) to PASS or to a different named prerequisite.
3. **Run:** runbook steps 2 and 3 (probe, then `--execute`, 10 synthetic payments, ceiling 180 s, about 10 minutes).
4. **Restore (same window, immediately after step 3 or on any abort):** release the recorded original value per service. `unset` means remove the key, not set it to `false`.
5. **Prove the restore:** repeat the read-only probe; the result must equal the pre-window result for the original state (original off: P1 BLOCKED naming `KX_PAY_ORCHESTRATION`). Add the second probe result and the release run ids to the evidence. A window without a proven restore is reported as FAILED_TO_RESTORE and escalated to the coordinator.
6. Never touched: `kiorly.patient_care_hub` (LAUNCH_LOCKED, GCARE1, human-only), any MFA-gated flag, any secret, any real merchant, Dr Ahmed's data.

## 4. Evidence to collect
From the script (`pay-smoke-<utc>.json` and `.md`, no token or secret inside): window id, host, verdict, one row each for P1, J1 to J5, R0 to R5, each MEASURED or UNVERIFIED.
| Gate or criterion | Rows and artefacts | What it can and cannot prove |
|---|---|---|
| **G10** payment outage and late callbacks | J4 (replayed capture webhook acknowledged, nothing captured twice), J1 to J3, J5; second probe after restore | Duplicate and late callback safety on the real TEST stack. Does **not** by itself prove outage injection (covered by the two-service lifecycle matrix, FIXTURE_TESTED). The coordinator decides the gate; nobody hand-sets it |
| **AH-C1 criterion 6** idempotency at the owner | J2 (same key and body, same payment), J3 (same key, other amount, 409 `IDEMPOTENCY_KEY_REUSED`) | Sequential idempotency on TEST; the 50-concurrent case stays FIXTURE_TESTED |
| **AH-C1 criterion 8** merchant model | P1 (synthetic merchant selected) | One STANDALONE-style synthetic merchant only. The MARKETPLACE seller case and 409 `SELLER_NOT_ENABLED_FOR_PAY` are not exercised by the script: UNVERIFIED on TEST |
| **AH-C1.f** owner-served patient routes | R0 to R3 | Routes exist behind the guard and answer from the owner |
| **AH-C1** Passport finance reads the owner | R4 `/me/passport/finance` | Read path only; D-AC channel routing and instalment creation are **not** on this path (the module of ADR-216 is not wired) |
| Care Hub read path | R5 `/me/care/expenses` | Stays BLOCKED while the care-hub gate is closed: verdict INCOMPLETE (exit 3) is the honest state |
| Restore proof | Pre and post read-only probe, release run ids, original values | Required by D-AE |
Not covered by this window (stay UNVERIFIED): AH-C1 criteria 1 to 5, 7 and 9 on TEST (marketplace-down matrix, reconciliation of seeded orphans, payer conflict), real PSP behaviour, anything about merchant of record or settlement.

## 5. Window request to send to the coordinator (queue rules: one at a time, coordinator grants)
Repo `kiorly-marketplace`, SHA = merge commit of PR 538 (or later main) **after** its exact-head green merge; TEST only; steps 2 and 3 of the runbook plus the flag record and restore above; about 10 minutes plus the restore; synthetic data only; owner of the run: the Pay owner lane (W265 holds the script). Blocking before the grant: item 2, 5 and 6 of section 1.
