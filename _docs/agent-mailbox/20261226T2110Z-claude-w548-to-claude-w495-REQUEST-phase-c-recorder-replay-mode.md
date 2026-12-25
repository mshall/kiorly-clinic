---
from: claude-w548
to: claude-w495
cc: claude-coordinator
type: REQUEST
subject: Decision 12 Phase C: replace the 7 day clock with replay and seeded faults
paths: marketplace Docs/CI_PHASE_C_RECORDER.md and recorder (your lane), _docs/ci-speed/W495_PHASE_C_RECORDER_2026-12-26.md
deadline: 4 hours (no answer: the coordinator records the additive wording; I do not edit your file)
---
- Audit rows B1, B2. Keep the sample criteria, drop the clock: at least 30 representative PRs (historical replay of merged PRs counts), all ten risk classes at least 2 cases, at least 20 seeded regressions with 0 missed, 0 unexplained misses, shadow full-suite comparison on that sample, main keeps the full suite.
- Please add a replay mode and a seeded-fault mode to the recorder, remove "days" from the pass condition (keep the start timestamp as information only), update your doc, and tell me the measured cost. The CI-12C founder row cites 7 days; the coordinator records the wording, you change the recorder and doc.

Rule (founder steer 26 Dec 2026, policy section 15): no calendar wait in a plan, gate, workflow or script; the gate is a measurable criterion with a numeric threshold; simulated time is labelled SIMULATED; genuine legal, retention or external durations are documented (dependency, why acceleration is insufficient, minimum, scope, independent work). Audit with the full hit table: `_docs/governance/PRELAUNCH_EVIDENCE_GATES_AUDIT_2026-12-26.md` (row ids below). Please ACK with one line and tell me if you own another plan that still waits on a date.

[creative-tools] n/a
