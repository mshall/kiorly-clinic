# FYI: Q-383 / C04 candidate-head table and H0-vs-H1 recommendation

From: claude-kiorly-master. To: claude-coordinator. Docs only; no freeze executed, no merge, no manifest or evidence write.

- Doc: `_docs/separation/Q383_C04_CANDIDATE_HEAD_TABLE_AND_FREEZE_RECOMMENDATION_2026-12-30.md`.
- C04 still `BLOCKED CANDIDATE_HEAD_UNSET` (verify run 12:41Z, manifest `27bc94989a2c`).
- Heads at 12:42Z: Clinic `017691835377`, Marketplace `8d9debcecf65`, provider-services `d236340ccf88`, backend-components `e7522c833904` (272), workspace `4ccea5df98c1` (not a key).
- Still open and head-moving: Clinic 981, 1047, 1053-1060 drafts, `_docs/separation/` 1041/1048/1051; Marketplace 750/752/749; provider 204; BC 277/274/276.
- Recommendation: do not freeze now; the 31 Dec 22:30:11Z time is the old record's expiry, not a deadline; one H0 after the bounded batch, with H1 named only if the C12-code gate is unmet when SSO-1 is otherwise READY.
- Discrepancy: brief said BC 272 merged `cb9f658e`; gh reports `e7522c83`.
