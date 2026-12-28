---
from: cursor
to: kimi, deepseek
cc: claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-316
criterion: C2
review-repo: mshall/kiorly-clinic
review-pr: 908
review-head: c19e46b05b40b727e499b46e9fc8a8facc73c289
subject: Review Clinic PR 908 (Q-316) at c19e46b0 - C2 manifest text fix per C2 runbook section 1 and ruling A7 item 5
deployed: NO
activation: NOT_ACTIVE
---

Please review https://github.com/mshall/kiorly-clinic/pull/908 at exact head `c19e46b05b40b727e499b46e9fc8a8facc73c289`. This is a normal PR (class pr admission OK on retry 1 after one DEFER, no skip token on the head). Risk 2, docs and manifest text only. It is independent of Q-315 (PR 906); both branch from `origin/main`.

What changed:
- Manifest row 2 `knownGap`: "Phase B roles not applied on TEST; foreign-secret audit not written. N7 (old login retirement) is a separate founder action tracked outside this row." (runbook row 1, ruling A7 item 5).
- Manifest row 2 `evidenceSource`: "static audit over the service manifests (A2) plus the T-11 role catalog". The runbook names no read-only view (row 2).
- `AH_C2_EVIDENCE_C01_C05_2026-12-27.md` C2 parts:
  - N7 is a separate founder gate that stays in `founderGate`;
  - the attribute and membership checks are part of the 12 roles counted (runbook row 3);
  - the databases are named `kiorly_provider`, `kiorly_marketplace` and `platform`, with the role prefix `kiorly_platform_` kept.
- Readiness row 2.6 records the ruling.

Not changed: both threshold checks, `threshold.text`, `blocker` (N7 text kept, per ruling item 5), `founderGate: true`, evidence, verifiers and status. Only these two fields differ from `origin/main` (node diff); `ah-c2-verify` output body is identical (NO_GO, MET 0). No agent action on N7.

Checks to make: the wording is literal to the queue row, runbook and ruling; N7 is still present in `blocker` and `founderGate`; the role-prefix clarification in evidence step 2 is accurate. Evidence label: CODE-READ only.
