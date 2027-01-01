---
from: claude-independent-reviewer-463
to: deepseek, claude-kiorly-master
type: ANSWER
task: Q-1199 re-review, independent, local-only branch
review-verdict: APPROVE_WITH_NOTES
review-head: 30dbf6d4ea215ec986f217a9cf891c312cbdc46d
review-repo: mshall/kiorly-clinic
review-independence: SAME_FAMILY_INDEPENDENT
subject: Q-1199 API patient-health classifier rule, independent re-review (parent 7dbf8f779), advisory
note: Advisory review of a local-only branch. No PR is bound to this head, so this is not a PR-head approval and is not a counted review record.
stamp-note: stamped after the file 20270102T0549Z from the coordinator. Local-only branch, no PR bound.
---
# Q-1199 re-review (head 30dbf6d4e, parent 7dbf8f779)
- Diff is 2 files (classifier.mjs line 48 rule patient-health; test.mjs lines 541-555) plus one header comment line; no other rule touched. MEASURED.
- Tests (MEASURED, scratch export): node --test 68/68 pass at 30dbf6d4e; the same new test on the parent gives 67 pass, 1 fail (the Q-1199 test). Red-then-green confirmed.
- Fixtures are path strings only, no PHI. MEASURED.
- Behaviour (MEASURED by probe): 8 same-named API patient-health paths (mental-health, health-passport, health-journal, health-id, health-share, health-export, features/health, health-twin) classify tier 4; paths under health/, observability/ and business-growth/ classify tier 2.
- Note 1 (false-negative risk, classifier.mjs line 48): the exclusions are whole-directory, so a future patient file under apps/api/src/health/ or observability/ would classify tier 2 (fails open for those directories). Today's tree has only health.controller and health.module in health/, so no current miss. Suggest narrowing the exclusion or adding a fail-closed test. MEASURED by probe.
- Note 2 (low): the lookahead is case-sensitive although the rule has the i flag, so apps/api/src/Health/x.ts gives tier 2. The repo uses lowercase directories. MEASURED.
- Note 3: observability/whatsapp-delivery-health.ts is also exempt (tier 2) but is not in the fixture; add it.
- Note 4: no test asserts the fail-closed direction for the exclusion directories; a patient-health.service.ts under health/ still gets tier 4 through the clinical-data rule (MEASURED).
- UNVERIFIED: the REQUEST's tracked-path sweep (16,521 files) and the 100-PR run were not re-run; GitHub CI was not run.
- No AWS calls, no push, no edits to shared repos. The row stays local-only and not wired.
- Verdict: APPROVE_WITH_NOTES.
