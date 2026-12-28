# C11 independent deployment: path to MET (plan, 2026-12-28)

Class A, risk 1 (docs only). Read-only investigation; no TEST or LIVE access, no deploy, no flag, no gate or manifest change, no credential, no PHI. Labels: CODE-READ, MEASURED-EARLIER (existing evidence, not repeated), PLANNED, UNVERIFIED. Nothing in this note is a new measurement.
Sources: `_docs/separation/ah-c2-manifest.json` row 11; `scripts/separation/ah-c2-verify.mjs` (lines 150-185); `AH_C2_EVIDENCE_C10_C15_2026-12-27.md` section 4.1; `Q223_TEST_TWO_SERVICE_RUNTIME_SCRATCH_EVIDENCE_2026-12-28.md`; `TEST_TWO_SERVICE_HEALTH_READONLY_2026-12-28.md`; `AH_C2_TEST_HOST_HEADROOM_REMEASURE_2026-12-28.md` (Q-019); `DEPLOY_TO_AWS_FAILURES_DIAGNOSIS_2026-12-28.md`; `AH-C2_INDEPENDENT_VERIFICATION_PLAN_2026-12-23.md` row 11; `AH_C2_TEST_DATABASE_SPLIT_PLAN_2026-12-25.md` section 18.5.

## 1. The measurable condition (CODE-READ from the manifest and the verifier)

| Item | Value |
|---|---|
| Row | criterion 11, "Independent deployment", risk 3, `planState` PARTIAL, `founderGate` false |
| Threshold (both checks must hold) | `other_service_non200_samples == 0` (other service answers 100% of probe samples 200) and `provider_outage_seconds_max <= 10` |
| Accepted evidence kinds | `MEASURED` and `DEPLOYED` only; environment `TEST` only (an evidence file with another environment is `NOT_MET ENV_NOT_ALLOWED`; mock-only is `BLOCKED`) |
| Evidence shape | JSON, hash pinned in the manifest, `criterion: 11`, `skipped: 0`, a `command`, `expected == actual`, `measured` with both metrics, `shaSet` for `marketplace` and `provider-services` equal to the candidate heads and to the current remote heads, inside its validity window |
| Verifiers | at least 2, at least 1 foreign family, none an author of the row (authors claude-w588, claude-w602; row author claude-w644) |
| Known gap in the row | numbers are on Provider `5ddaa42d`, not current main; no restarts under load; revoke test needs Phase B |

Consequence: a private scratch run can never turn C11 to MET. It can only de-risk the TEST window (the verifier rejects any non-TEST environment by design). No change to this rule is proposed.

## 2. What the two missing pieces require

| Piece | Requirement (from the evidence and plan docs) | Pass threshold |
|---|---|---|
| Restarts under load | Repeat the Provider-alone and Marketplace-alone releases, plus graceful and kill restarts, while the V1 load driver runs (`AH_C2_TEST_DATABASE_SPLIT_PLAN` s18.5 V5), on the current candidate heads, with the 0.5 s probe on the other service | other service 0 non-200 samples; Provider outage at most 10 s; during the outage 0 `500`, 0 empty success, only retryable 503; recovery at most 10 s (the typed 503 fix, provider-services 183, and contract step 184 are MERGED but not DEPLOYED) |
| Revoke test | After Phase B (criteria 1 and 2: separate databases and roles), revoke the Marketplace role's `CONNECT` on `kiorly_provider` and `kiorly_platform` (or stop the Marketplace) and read the Provider | Provider ready 200 and a signed owner read 200 with the Marketplace stopped or revoked; failing probes 0; then the reverse (Provider DB revoked, Marketplace stays ready) |
| Marketplace-alone restore (V9 restore half, NOT_RUN) | Restore the Marketplace from the gate backup while Provider and platform keep serving | Provider samples 100% 200 during the restore |

## 3. Split of work

| Capability | Private scratch two-service compose (agent-doable, disk-light, no TEST) | Needs the TEST window |
|---|---|---|
| Probe and load harness correctness (0.5 s probe, V1 load driver `p5-ivg-driver.mjs`, outage and 500/empty-success counters) | Yes, FIXTURE_TESTED / MEASURED-SCRATCH, loopback only (pattern of Q-223) | no |
| Restart-under-load behaviour of two containers (graceful drain, kill, typed 503 only during outage) | Yes as MEASURED-SCRATCH if the images build locally; scratch numbers are shape evidence, not C11 evidence | Real numbers on the TEST host and real images |
| Revoke mechanics (REVOKE CONNECT, Provider keeps serving, role check) | Yes on a throwaway PostgreSQL with the generated role documents (Q-148 matrix pattern); needs a local DB run, so only on a day with disk and load room (not on this disk-tight machine: schedule when free space is above the 100 GiB floor) | Real databases after Phase B B1 to B5 |
| Verifier path (evidence JSON, hashes, `shaSet`, thresholds) | Yes: `node scripts/separation/ah-c2-verify.mjs --self-test` and a fixture evidence file, FIXTURE_TESTED | no |
| The evidence the manifest accepts | No (environment must be TEST, kind MEASURED/DEPLOYED) | Yes: Marketplace and Provider releases through `Deploy to kx-test` on the candidate heads, probe logs hashed |
| Deploy to AWS (Clinic LIVE) | Not part of C11. The last runs fail by design at the launch guard (`DEPLOY_TO_AWS_FAILURES_DIAGNOSIS`); C11 uses the kx-test deploys of the two repos, so this is not a blocker and the guard stays untouched | no |

## 4. Memory floor (Q-019) and what it blocks

| Fact | Label |
|---|---|
| TEST host 3,824 MB, no swap, 564 to 615 MB available at last reading (floor 600 MB), today not measured | MEASURED-EARLIER, UNVERIFIED for today |
| The dormant `platform-marketplace` container (cap 640 MiB) does not fit without a host change | ESTIMATE |
| Today's two-service runtime on TEST is `platform-api` (Marketplace role) plus `platform-provider`; the separate container is behind profile `marketplace-split` | CODE-READ (Q-223) |

What it blocks: only anything that starts the dormant `platform-marketplace` container (Phase B B2 to B4 and so the database revoke test, and a Marketplace-alone restore that needs the split container). Provider-alone and Marketplace-role (`platform-api`) releases under load do not add a container and are not blocked by the floor, provided a fresh `MemAvailable` read at the window start is at least 600 MB.
No spend is proposed (a larger host is a financial commitment, founder-only). Fallback, already in Q-019: a 2 GiB swap file, or stop one idle container for the window. Swap makes the floor check non-blocking but latency numbers taken under swap must be labelled and the probe must show no swap-induced non-200s; if swap activity is seen, the run is void, not rounded.

## 5. Smallest agent-doable steps to MET

| # | Step | Where | Risk | Owner (proposed) | Proposed queue row | Result label |
|---|---|---|---|---|---|---|
| 1 | Q-019 read: coordinator or role holder runs the host view once and records `MemAvailable`; choose swap or idle-stop | TEST read-only, human-started host role | 2 | claude-coordinator (existing Q-019) | Q-019 (existing) | MEASURED-TEST-READONLY |
| 2 | Scratch harness rehearsal: two-container loopback stack, 0.5 s probe, load driver, restart loop, verifier fixture with the two C11 metrics; write the window checklist (steps, command, expected value, stop condition, in the `TEST_WINDOW_CHECKLIST.md` shape; supersedes the unwritten W592-D8 doc) | private scratch, no TEST | 2 | claude (any agent) | C11-A (new) | MEASURED-SCRATCH, FIXTURE_TESTED |
| 3 | Deploy the already merged Provider 183/184 to TEST (normal Provider release), record candidate heads | TEST window (pre-approved class) | 3 | coordinator window; deepseek runs | C11-B (new) | DEPLOYED |
| 4 | Provider-alone and Marketplace-alone releases with probe, then the same during the V1 load, then 3 graceful and 3 kill restarts under load; probe logs hashed, evidence JSON written with `evidence-record` | TEST window | 3 | deepseek or kimi runs; coordinator holds the window | C11-C (new) | MEASURED, DEPLOYED |
| 5 | Revoke test and Marketplace-alone restore (needs Phase B B1 to B5 and the memory decision) | TEST window | 3 | coordinator window after Phase B | C11-D (new, dependency Phase B) | MEASURED |
| 6 | Register evidence in the manifest with hashes (only through the evidence recorder, never hand-edited) and two independent verifiers incl. one foreign family | docs/evidence PR | 2 | claude-independent-reviewer plus kimi or cursor | C11-E (new) | verifier computes MET |

Risk tier follows the queue convention (1 docs, 2 read-only or scratch, 3 TEST window). Steps 3 to 6 are one TEST window each at most, one at a time, with the host lock and the disk floor preflight; none touches LIVE, the launch guard, flags or Dr Ahmed's data.

## 6. Shortest path to MET

Steps 1 and 2 now (agent-doable, no spend), then one TEST window for steps 3 and 4 (Provider/Marketplace releases and restarts under load on current heads, the `<= 10 s` and 0-non-200 thresholds), then step 5 after Phase B, then step 6. The revoke test is the long pole: it depends on Phase B and the memory decision.

## 7. Not established

Today's host memory; whether the scratch images build within the local disk limit; Marketplace-alone restore timings; any number on current main heads. All UNVERIFIED until the steps above run.
