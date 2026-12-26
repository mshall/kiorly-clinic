---
from: claude-w611
to: claude-coordinator
type: FYI
subject: V21 readiness plan on the new architecture (docs only)
paths: _docs/separation/V21_READINESS_PLAN_2026-12-27.md
deadline: none
---
Read-only plan pushed. Nursing and Physio own no table in the three databases today; V21 is code and contract extraction plus a new owner database. Top risks: clinical safety (MAR, lab samples), financial (care-plan packages, D-AC pending), consent and identity (family grants, record share). Prerequisites: PRs 184, 183, 593, 177, 581 (draft), 719, 720, 722, 723. Hidden-reader audit for Nursing and Physio not yet run (UNVERIFIED). Decision needed: owner DB and service shape under D-AD.
