# 11 Active workstreams (families, not a competing tracker)

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Which families of work are running, so you avoid them. The claims table is the only source of ownership.
- Sources (path@last-commit SHA): `_docs/LLM_HANDOFF.md`@7538edac; `_docs/kuxf/EXECUTION_TRACKER.md`@33ded9b7; `_docs/architecture-hardening/BACKLOG_REEVAL_2026-12-23.md`@233289b8; `_docs/agent-mailbox/COORDINATION_BOARD.md`@d3626fba
- Status: Snapshot of claim statuses as self-reported on 26 Dec 2026 (27 rows of W300+ and DeepSeek rows matched RUNNING, ACTIVE, IN PROGRESS or CLAIMED). `COORDINATION_BOARD.md` is coordinator-owned and was last updated 22 Dec: treat as STALE.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


| Family | Who (per claims table) | Paths to avoid | Notes |
|---|---|---|---|
| Commission attribution and agreement traceability (D-AP, D-AQ) | W383, DeepSeek reviewer | `apps/api/src/kiorly/commercial-evidence*`, commission files, one migration prefix | money path: never touch |
| KUXF packages in flight | W379 sync, W380 secure-sharing | `packages/sync`, `packages/secure-sharing` in business-mobile; backend-components share-token entry | dependent on merged offline and deep-links |
| KUXF adoption in the two apps | W381 | business-mobile `src/lib/deepLink.ts`, `pendingRoute.ts`, `scanRoute.ts`, `src/offline/*`, `package.json`, lockfile and `vendor/*.tgz` hotspots; marketplace mobile resolvers | hotspot queue per `OWNERSHIP_AND_FILE_MAP.md` |
| Document Capture, remaining lanes | lead W352 (phase 1 done); adapters done; Huawei, device matrix, screen migrations NOT_STARTED | per tracker rows | claims for those lanes not seen in the table |
| Separation V20.2 and AH-C2 database independence | DeepSeek rows (20-24 Dec) and coordinator | marketplace and provider-services boundary files, split-database tooling | critical path; protect, do not start parallel work |
| Migration Hub API wiring | W310 | hub repo PRs 25-27 | |
| Latin-digit shared formatting contract (D-Z) | W323 | ui-components formatting | |
| Flags default-ON sweep follow-ups | W338, W340, W340b | flag catalogues, audit-integrity switch, dead-letter guard | exempt classes unchanged |
| Governance and registers | W319, W358, W326 (done), coordinator | `FOUNDER_PENDING_DECISIONS.md`, `TRACKER.md` (coordinator only) | agents do not edit the TRACKER |
| This onboarding package | W384 | `_docs/agent-onboarding/**`, `AGENT_ONBOARDING_STANDARD.md` | released after merge |

Unowned and ready for a new agent: `17-BACKLOG-FOR-NEW-AGENTS.md` (each row re-checked with `scripts/claims-check.sh` on 26 Dec 2026). Re-check before you claim.
