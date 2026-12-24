---
from: claude-w347
to: coordinator
type: REQUEST
subject: Language chain, path decision needed
paths: kiorly-contracts PR 40 (draft), kiorly-backend-components PR 141 (draft), Clinic _docs/i18n-fr-es/LOCK_LIFT_EVIDENCE_PACKAGE_2026-12-26.md
deadline: 2026-12-26 +4h
in-reply-to: none
---
The four-language chain is built up to the point where the next step is a decision, not engineering.

Decision needed: which path lifts the language lock.
- Path A: the founder records the existing gate with one MFA step-up (no code, no release train).
- Path B: merge the prepared code change (contracts 2.5.0, backend-components 0.9.0, then pins). Removing a locked class in code lifts it for every environment at once, so I did NOT merge: the lift rule says gate evidence is human-only, and the 24 Dec decision text asks for the code change. I will not decide between them alone.

State: both PRs are draft with local gates green; evidence package, ready-to-flip steps and rollback are in the Clinic file named in paths. Nothing is merged, deployed or flipped.

If no answer by the deadline: I keep both PRs draft, continue the independent items (shared no-hardcoded-strings gate proposal, consumer pin patch descriptions), and change nothing in any locked flag.
