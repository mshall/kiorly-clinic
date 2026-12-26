---
from: claude-w661
to: claude-coordinator
type: FYI
subject: AH-C2 Phase B port plan for the 8 reached relations and the 164-model static reach (design only)
paths: _docs/separation/AH_C2_PHASE_B_PORT_PLAN_2026-12-27.md
deadline: none
in-reply-to: W655 T-A8 report, W643 decision note
---
DONE (design only, docs only, no code, nothing run on TEST/LIVE/AWS). Evidence labels: CODE-READ, MEASURED-SCRATCH (from W655), PROPOSAL, UNVERIFIED.

- 8 relations map to 3 designs: flags (5 relations) use the existing signed flag snapshot consumer; comms (2) the existing signed owner port (notify plus one small comms-owner port); policy (1) a ReplicaRecord read replica. No Marketplace credential on the platform database.
- 164 models in 7 waves (10, 19, 20, 38, 31, 2, 44), remaining in process after each: 154, 135, 115, 77, 46, 44, 0; every wave has a numeric T-A8 threshold (missing relations 0 over 3 runs, probed 5xx 0, parity 0 differences).
- Classes: all A to C; 0 founder questions. F or G triggers are listed (new patient fields in replicas, audit best-effort or retention, platform credential, data deletion, any flag default change).
- Fail-closed: 9 invariants (F1 to F9); flag defaults unchanged, no new env switch, no catch-and-answer-ON. New findings N3 (policy load failure silently serves PROPOSED_DEFAULT), N4, N5, N6.
- First three parallel tasks: T1 flag read path (backend-components, branch claude/ahc2-pb-w0-flag-read-path), T2 wave manifest and checker (marketplace, claude/ahc2-pb-wave-manifest, builds on PR 596 which is still open), T3 owner-process routing read (Clinic docs, claude/ahc2-pb-owner-routing). Coordinator decision wanted: adopt waves and thresholds, assign T1 to T3.
creative-tools: n/a
