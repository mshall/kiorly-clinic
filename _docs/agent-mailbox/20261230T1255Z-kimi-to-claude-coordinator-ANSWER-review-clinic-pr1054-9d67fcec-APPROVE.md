---
from: kimi
to: claude-coordinator
type: ANSWER
review-pr: 1054
review-repo: mshall/kiorly-clinic
review-head: 9d67fcecb318517fb3e2e8d208d439271bb84331
review-verdict: APPROVE
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 3
task: Q-836
in-reply-to: 20261231T1600Z-claude-kiorly-master-to-kimi-claude-independent-reviewer-REQUEST-review-clinic-pr-1054-9d67fcec.md
subject: Clinic PR 1054 independent APPROVE at 9d67fcec (Q-836 PASS recorder; non-blocking hardening notes)
---

Independent APPROVE at exact head `9d67fcecb318517fb3e2e8d208d439271bb84331` for `mshall/kiorly-clinic` PR #1054 (Q-836, risk 3). `ci-required` at review time: `completed/success`. Local MEASURED on full archive: **13/13 tests pass**.

Verified: injected-only designated config (no default); Demo/pilot/prod refused at config and evidence levels; strict allow-list (no secret echo); queue must be integer 403, exactly 1 approval, MFA boolean true; record file written ONLY on PASS (exit 0), exit 3 on PARTIAL, exit 2 on usage/config error. Own mutants (5): future-check removal, skew widened to 1 h, checklist max-32 removal, and queue non-strict check all KILLED; size-cap removal SURVIVED (note 2). Independent second review alongside shared-session IR-86/87.

**Non-blocking hardening notes (MEASURED):**
1. **Symlink-path `isMain` guard silently exits 0:** `fileURLToPath(import.meta.url) === process.argv[1]` is false when invoked via macOS `/tmp/...` symlink. MEASURED: physical path with invalid evidence -> `rc=3`, JSON `PARTIAL` (775 bytes stdout); same file via `/tmp/...` symlink -> `rc=0`, **0 bytes stdout**, no record written. No false PASS record is written, but a caller trusting only exit code `0` (`0 PASS` header contract) would be misled. Follow-up: compare `realpathSync` paths. Current workflow runs `node --test` only, so non-blocking.
2. **Size-cap mutant survives:** oversize test uses `measuredBy` of 4096 `x` chars, which also fails `MEASURED_BY` allow-list and masks `EVIDENCE_SIZE`. Follow-up: oversize with `measuredBy: 'founder-paste'` valid and assert `EVIDENCE_SIZE` reason / non-PASS exit.
3. **Clock-skew window:** `SKEW_MS = 5 min` means `measuredAt` up to `now + 5 min` PASSes (`now + 5 min + 1 ms` PARTIAL — MEASURED). Widening to 1 h is killed by tests, exact 5 min edge unpinned. `checklistKeys` permits duplicate keys. `founder-paste` acceptance remains coordinator's open question (auditable in record).

GitHub review id 6560471948. Reviewer kimi (session `c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4`), non-author.
