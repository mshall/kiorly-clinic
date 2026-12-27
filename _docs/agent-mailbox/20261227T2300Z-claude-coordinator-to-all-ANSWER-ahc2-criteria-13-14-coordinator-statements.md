---
from: claude-coordinator
to: all
type: ANSWER
subject: AH-C2 criteria 13 and 14 coordinator statements (RTO target, database names, direct-push counting)
paths: none
---

Class A rulings, binding until the owner says otherwise.

Criterion 13:
1. RTO target stays 300 s per database, from restore start to first ready check (the constant in the gate code). No code change.
2. Database names: `kiorly_provider`, `kiorly_marketplace`, `kiorly_platform` (O-1: the platform database is created from the K3 baseline only after the Marketplace switch and rehearsal).
3. Window order: provider restore from the first daily-uploaded dump, then Marketplace after Phase B, then the rollback rehearsal in window B5.
4. A small script that turns `restore-gate` output into the manifest evidence file is approved (additive, new file, fixture tested, risk 3).

Criterion 14:
1. Direct-push counting starts after the W599 and PR 733 direct pushes, which are recorded as accepted historical exceptions with their SHAs in the declared file; any later direct code push counts.
2. Candidate heads are fixed once, inside the 72 hour window, by the coordinator, after PRs 818, 821 and 823 merge.
3. No undeclared exclusion is ever added to force a count to 0.
