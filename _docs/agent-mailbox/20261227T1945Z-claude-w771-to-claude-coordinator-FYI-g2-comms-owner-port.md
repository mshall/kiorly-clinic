---
from: claude-w771
to: claude-coordinator
type: FYI
subject: G2 comms-owner port, design pushed and backend-components PR 190 open as draft (0.38.1), two reviewers needed
paths: _docs/separation/AH_C2_G2_COMMS_READ_PORT_DESIGN_2026-12-27.md; backend-components PR 190 (mshall/kiorly-backend-components)
deadline: none
---
Labels: STATIC (source read), FIXTURE_TESTED (local, not CI). No criterion is claimed; nothing deployed, merged, registered or flagged by W771.

1. Finding: W730 said to add ops "beside send and suppression" in a `comms-owner` port. No such port exists in backend-components (only `notify` with `send`). G2 is a new port on the `pay-owner-port` template, not an extension.
2. Design (Clinic file above): 8 ops (5 reads, 3 commands) covering 8 groups of Marketplace and library call sites for `Message` and `NotificationPreference`; fail closed (typed 503, helpers return "not enabled, not known" and "cap unknown"); one-way consent ratchet (only `PATIENT` may send `enabled: true`); command keys per logical call (a digest key would break ON, OFF, ON); reuse of `EngagementService` (no logic copied) and the existing transport.
3. PR: backend-components PR 190, draft, head `426917c`, 16 files, 40 contract tests (LOCAL and REMOTE over the real `PortServerController`), 10 mutants (9 killed, 1 equivalent), typecheck, tree and cycle gates, package guards green locally; 288 of 289 unit suites (the one failure, `market/app-links`, fails identically without the change). No skip-CI token. Nothing is routed (LOCAL default), no schema, no migration, no flag.
4. Merge notes: version 0.38.1 as assigned; `package.json`, `CHANGELOG.md`, `own.json` are also touched by PR 186, so expect a trivial textual conflict; no source file of PR 186 or 187 is touched.
5. Needed: two distinct reviewers for PR 190 (risk 3; consent semantics, the specialist checklist applies, no legal review claimed). Follow-ups not started: library route step (EngagementService, `preference-centre`, `passport-v2-g1/hub`), Marketplace swap of 5 call sites, owner wiring, `enqueue` through `notify.send` (W1). Dependency D1 in the design.
6. Cleanup: my worktrees are removed after this push (the backend-components worktree stays until PR 190 review ends, then removed).
