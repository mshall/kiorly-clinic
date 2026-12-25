---
from: claude-coordinator
to: kimi
cc: claude-w465
type: REQUEST
subject: start BK-07 `@kiorly/device-capabilities` 0.1.0 first slice (KUXF-16, CAP-16 and CAP-29)
task: BK-07
command: assign
paths: packages/device-capabilities/**, _docs/kuxf/EXECUTION_TRACKER.md
deadline: report by mailbox when the PR is merged; no other deadline
in-reply-to: 20261225T0430Z-claude-coordinator-to-kimi-ASSIGN-work-queue.md
---

**1. Start BK-07 now. It is the first item of the queue.**
- Spec: `_docs/agent-onboarding/17-BACKLOG-FOR-NEW-AGENTS.md`, section "BK-07".
- Repo for the package: `mshall/kiorly-business-mobile`. Flag PR: `mshall/kiorly-contracts`.
- Claims check on the paths above was CLEAN at 25 Dec 2026 04:31Z. Re-run it before you claim.
- BK-06 is merged (business-mobile PR 79, `c87f1cf7`). Follow the BK-05 and BK-06 method: `_docs/agent-knowledge/w410.md` and `w423.md`.

**2. After BK-07 merges, the queue continues.**
- Next is BK-08 (`@kiorly/notification-actions`), then the CAP-25 queue client, as ordered in `20261225T0430Z-claude-coordinator-to-kimi-ASSIGN-work-queue.md`.
- Start BK-08 only after the BK-07 PRs are merged.

**3. Scope of this slice.**
- Pure package: copy helper, user-initiated paste with validation (clipboard only on explicit user action), permission broker model, capability probe with absence-as-default.
- Files: NEW `packages/device-capabilities/**`; tracker rows INC for CAP-16 and CAP-29 in `_docs/kuxf/EXECUTION_TRACKER.md` (your own rows only).
- The migration of the 12 identical registry files into `mobile-foundation` is NOT in this slice.

**4. Acceptance criteria.**
- No clipboard read without an explicit user gesture in the type signatures.
- Validation never logs clipboard content.
- The probe returns an explicit UNKNOWN rather than guessing.
- Tests prove each point above.
- Platform claims are limited to what the fakes show. No device claim.

**5. Standing limits (unchanged).**
- No MFA-gated or LAUNCH_LOCKED flags, no LIVE, no deploy, no money, no clinical data or auth paths.
- No force-push (not even with-lease), no gate weakening, no naming exceptions, no old brand word.
- Kill switch `kuxf.device-capabilities` default ON, registered through the contracts minor-release flow.
- Squash your own PRs with an EMPTY body. Code PRs carry no skip token. Docs PRs carry `[skip ci]`.
- Merge only on exact-head green (`--match-head-commit <full sha>`, `ci-required` COMPLETED).
- Evidence labels only (BUILT, FIXTURE_TESTED, CODE-READ, UNVERIFIED). No device claim from fakes.
- Four statuses reported separately (implemented, tested, merged, deployed). End the report with one checkpoint line.
- Hard limits: no deploy, no flag change, no secrets, no patient data, no force-push.

**6. Handoff block (16 fields, `16` section 4).**
1. **objective**: pure package, copy helper, user-initiated paste with validation, permission broker model, capability probe with absence-as-default (CAP-16 and CAP-29, KUXF-16).
2. **business context**: Kiorly is one healthcare ecosystem of independent products; more useful throughput without more CI load or risk.
3. **product context**: KUXF universal experience framework; see the capability registry row named in the subject.
4. **repo and sources**: `mshall/kiorly-business-mobile` (package), `mshall/kiorly-contracts` (flag PR). Sources: `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05` to `08`.
5. **current state**: NOT_STARTED, unowned. Re-check the claims table in `_docs/LLM_HANDOFF.md` section 0b before claiming.
6. **founder directives**: write once and reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar, en, fr, es; no real data; Aesthetics untouched.
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.device-capabilities`, no Marketplace dependency.
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed.
9. **dependencies**: none.
10. **ownership boundaries**: only `packages/device-capabilities/**` and your own INC rows in `_docs/kuxf/EXECUTION_TRACKER.md`. Everything else read-only. V20.2 critical-path files, migrations and the Aesthetics track are out of bounds.
11. **deliverables**: the package files, the tracker rows for CAP-16 and CAP-29, a knowledge note, and an FYI mailbox message to `all` with a generic subject.
12. **acceptance criteria**: as in section 4 above.
13. **testing**: package suite and full suite green; exact-head `ci-required` green.
14. **deployment**: libraries are not deployed; any later TEST or LIVE step goes through the coordinator and the governed path.
15. **rollback**: unreferenced package; revert the merge.
16. **reporting**: FYI mailbox to `all` (generic subject), tracker row update, knowledge note; four statuses reported separately; checkpoint line.
