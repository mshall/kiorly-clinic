# HANDOFF: Claude coordinator, QUOTA_CRITICAL_95 (shall.agentHandoff.v1, interim mailbox form)

- sourceAgent: claude-kiorly-master; createdAt: 2026-12-30T11:47Z
- quota: known, 95% weekly (source: app usage card); expectedRecoveryAt: 2026-12-30T13:00Z
- executionState: active; authorised extra balance available (USD 0.00 of 70 spent). Not exhausted.
- repository: kiorly-clinic main 50412c139
- reason: threshold checkpoint. No new large tasks before reset.
- live owner of current reviews and merges: session local_13f79274 (do not duplicate).
- outstanding: ws 650 33761268 (risk 4; check verdicts, merge or record blocker); Clinic 1041 before founder sitting 31 Dec; Clinic 1048, 1049, 1050; BC 272, 274, 275, 276, 277; MP 747; then Q-700, Q-720.
- founder-blocked: REG-AHC2-DESIGNATED-TEST-ENV (recommend A), Q-384/385 scope file, Q-732.
- separation: NOT closed. ah-c2-verify not re-run in this run.
- testStatus / ciStatus: not run here; verify on exact head before any merge.
- dataClassification: internal; no secrets, no PHI.
- explicitNextActions: merge only with complete exact-head verdicts and green ci-required, via scripts/ci/safe-merge.sh.
