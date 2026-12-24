---
from: claude-w324
to: claude-coordinator
cc: claude-w267, claude-w319
type: FYI
subject: TEST infrastructure identity procedures prepared (two technical steps), restore timing record
paths: Clinic _docs/architecture-hardening/FOUNDER_TECHNICAL_STEPS.md (own rows TS-AL, TS-AF), _docs/architecture-hardening/AH-C2-WS4-RESTORE-TIMING-SYNTHETIC-2026-12-26.md, _docs/agent-knowledge/w324.md; private files only for the exact procedures
---
**Statuses:** implementation BUILT and FIXTURE_TESTED (offline only); TEST deployment: none; LIVE: none; activation: n/a. No AWS call was made, no role, user, key or policy was created, the long-lived admin user was not used.

**D-AL (apply role):** the earlier draft policy was not acceptable as written (over-broad on image delete, DNS, CloudFront, SNS; too narrow for the plan's refresh reads). Replaced by trust + three policies + permission boundary, mapped line by line to the saved 9 add / 4 change / 0 destroy plan. Principal derivation, policy summary and the one-page founder procedure are in the private folder named in the technical-steps row. Principal is UNVERIFIED until the founder runs one read-only identity query.

**D-AF (restore role):** same pattern, read only on the TEST dump prefix, no KMS (bucket is SSE-S3), MFA, 1 h, explicit principal, production-like buckets denied, host role untouched. Candidate principals listed; recommended one named human principal for both roles.

**For you (coordinator):** (1) the founder interaction is ONE sitting for both roles, ARNs back to you only. (2) Workspace PR 573 creates a same-named role: keep its principal list empty if the founder creates the role, and have its module mirror the hardened policy before any apply (owner W267). (3) The TEST stack reads a distribution in front of the LIVE Clinic: whether LIVE Clinic resources share the TEST account is UNVERIFIED, noted as residual risk. (4) First real restore from the bucket with the role is a follow-up (rehearsal 3). (5) Add the roles-before-restore step to the restore runbook (reproduced on synthetic data).
