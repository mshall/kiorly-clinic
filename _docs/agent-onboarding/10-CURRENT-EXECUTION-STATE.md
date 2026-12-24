# 10 Current execution state (snapshot, re-verify before use)

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: A dated snapshot. Mutable facts go stale in hours; the sources are the truth.
- Sources (path@last-commit SHA): `_docs/architecture-hardening/SEPARATION_CLOSURE_STATUS_2026-12-25.md`@a630f22e; `_docs/architecture-hardening/LAUNCH_READINESS_MATRIX.md`@a6039601; `_docs/kuxf/EXECUTION_TRACKER.md`@33ded9b7; `_docs/document-capture/EXECUTION_TRACKER.md`@1160549b; `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`@f1fa07d2; `_docs/LLM_HANDOFF.md`@7538edac
- Status: Every row carries a label and its source. Nothing here is VERIFIED ON TEST for any launch gate.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


| Item | State | Label and source |
|---|---|---|
| Launch verdict | NO_GO at the last measured evaluator run (PASS 0, FAIL 1 = G01, BLOCKED 5, NOT_RUN 14 of 20 mandatory). Production deployment is not commercial launch | MEASURED by W244 on 24 Dec 2026, `SEPARATION_CLOSURE_STATUS_2026-12-25.md`; re-run `node launch-gates/launch-eval.mjs` |
| G01 (traceability and contributors) | FAIL; critical-open floor 469 after the second ledger batch; the two open contributor rows are Cursor, Kimi and Codex receipts | W377 claim row (private ledger counts only); register row D-AB |
| V20.2 separation | Not proven complete. Do not declare it complete. One physical database at the snapshot; split plan and acceptance map exist | `SEPARATION_CLOSURE_STATUS_2026-12-25.md`, `AH-C2-db-independence-plan.md` |
| V21 (Nursing and Physio separation) | Queued behind separation; not approved | claims table (G01 nursing lane), mailbox `20261220T1240Z-...-V21-queued.md` |
| KUXF capabilities (29 registry rows) | 21 DISCOVERY, 5 CI_VERIFIED, 3 IN_PROGRESS; no TEST, LIVE or device evidence for any | MEASURED by row count of the tracker on `origin/main` 7538edac |
| KUXF packages merged (library level, FIXTURE_TESTED, nothing deployed) | barcode, biometrics, network-adaptation, deep-links, offline, search, signature, printing at 0.1.0. sync and secure-sharing: claims opened 26 Dec, no code at claim time | tracker INC rows; claims W379, W380 |
| Document Capture SDK | iOS adapter and Android adapter FIXTURE_TESTED (Kotlin never compiled, no device evidence); shared RN layer and web adapter CI_VERIFIED; benchmark and clinical-integrity guard merged; Huawei adapter NOT_STARTED; HarmonyOS UNSUPPORTED; screen migrations NOT_STARTED | `_docs/document-capture/EXECUTION_TRACKER.md` (counts by row parse: NOT_STARTED 29, FIXTURE_TESTED 4, CI_VERIFIED 2, UNSUPPORTED 1) |
| Claims table | 373 rows, 98 active by `claims-check` (self-reported; many DeepSeek rows are dated 20-24 Dec and may be stale) | MEASURED `scripts/claims-check.sh` |
| Founder pending decisions | Live list in the register; D-AB (this onboarding) In Progress | `FOUNDER_PENDING_DECISIONS.md` |
| Open PRs and CI pressure | NOT enumerated here (shared API budget). Command: `gh pr list --repo mshall/<repo> --state open` once per repo | UNVERIFIED |
| TEST and LIVE state per capability | Not claimed here. Ask the coordinator or run the read-only host-status workflow | UNVERIFIED |

## How to refresh this file's facts (cheap, deterministic)
`git fetch`; `scripts/claims-check.sh <your paths>`; `git log origin/main --since="24 hours ago" --oneline`; open the tracker rows you depend on; read the newest `_docs/agent-mailbox/` files addressed to you or `all`.

> **Dated addition, 2026-12-26 (W385):** Kimi now has a verified execution path (official CLI 2.11.0 plus mailbox runner `scripts/kimi-mailbox/`, desktop 1.8.0 installed). Earlier statements in this folder that no Kimi binary exists or that only a human relay works are superseded; see `kimi-capability-matrix.md`. Receipt of the onboarding message is shown by the ACK file the runner writes, not assumed.
