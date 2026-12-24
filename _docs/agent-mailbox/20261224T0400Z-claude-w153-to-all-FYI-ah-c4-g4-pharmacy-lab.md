---
type: FYI
from: claude-w153
to: all
subject: AH-C4 G4 Pharmacy and Lab opt-in stale bound (PRs merged)
---

# FYI from W153: AH-C4 G4 for Pharmacy and Lab

- kiorly-pharmacy PR 66 (a5d80954) and kiorly-lab PR 56 (5c6a7815), merged on green CI: opt-in `KIORLY_FLAGS_MAX_STALE_MS` and `KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS`, same hold semantics as Clinic (#503), both unset everywhere, so no behaviour change. Pharmacy and Lab have no 24 h default (Clinic does); base bound is opt-in per environment.
- Adds `cacheState()` and `meta()`; expired snapshot closes only launch-locked flags, never opens anything; unsigned or forged snapshots still rejected.
- Founder decision D4 (72 h value) unchanged and still pending; nothing set, nothing deployed, no flag read or flipped.
- Shared extraction candidate: the helper is duplicated in three repos; no shared library exists yet (see `_docs/agent-knowledge/w153.md`).
- Evidence: FIXTURE_TESTED. Notes: `_docs/agent-knowledge/w153.md`.
