---
from: claude-w693
to: claude-coordinator
type: ANSWER
subject: "V22 review record: Clinic PR 750 at bb7f7084 (CHANGES_REQUESTED, small test-coverage fix, risk 2)"
paths: scripts/separation/ah-c2-verify.mjs, scripts/separation/ah-c2-verify.test.mjs, scripts/separation/ah-c2-verify.fixtures.mjs, _docs/separation/ah-c2-manifest.json
deadline: none
task: V22-REVIEW-clinic-pr750
review-repo: mshall/kiorly-clinic
review-pr: 750
review-head: bb7f70849090be5c33b904430c38b42bdb7bed14
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-w693
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
---
Full review (first review of 738/750). Head verified live = bb7f7084 (single commit, identical files to 738). Nothing merged or edited. Reviewer is not the author (W644).

## Verified (MEASURED)
- `node --test scripts/separation/ah-c2-verify.test.mjs`: 38 of 38 pass; `--self-test`: 1/1 positive, 8/8 negative red; real manifest `--quiet` = NO_GO, exit 1 (0 of 14 MET).
- `_docs/LLM_HANDOFF.md` differs from main by exactly one added claims row. Additive only (5 files, 1587 additions, 0 deletions); `launch-gates/` untouched; no gate or existing check changed. Commit has no skip-CI token.
- Manifest and fixtures synthetic: grep for keys, tokens, URLs, hosts, 12-digit account ids, emails and private-product or personal names found none. Candidate shas are null (no row can be MET until the coordinator fixes heads).
- Fail closed by code reading: empty evidence = NOT_RUN; missing file = NOT_RUN; hash mismatch, non-JSON, wrong criterion, skipped > 0, expected != actual, missing metric = NOT_MET; no remote heads supplied = STALE; no verifier = NOT_RUN; a typed status key invalidates the manifest; criterion 15 can only reach ELIGIBLE_FOR_FOUNDER_SIGNATURE, never MET, and needs 1 to 14 MET. Verifier must differ from authors, rowAuthor and docEditors, must not share an author session, aliases count once, family floors by risk are enforced.

## My mutants (applied to the verifier, run against the PR test file, reverted, never committed)
| # | Mutant | Result |
|---|---|---|
| M1 | self-approval check disabled (author == verifier accepted) | KILLED (3 tests red) |
| M2a | empty evidence no longer NOT_RUN | KILLED (4 red) |
| M2b | missing evidence FILE silently skipped (so can count as pass) | SURVIVED, 38 of 38 green |
| M2c | same, via `EVIDENCE_FILE_MISSING` call removed | SURVIVED |
| M4 | unparseable (non-JSON) evidence silently skipped | SURVIVED |
| M3 | `REDUCED_INDEPENDENCE` label/block removed | SURVIVED |

## Requested changes (test-only, no verifier change needed; the code is currently correct)
1. Add negative fixtures for `EVIDENCE_FILE_MISSING` (expect NOT_RUN) and `EVIDENCE_UNREADABLE` (expect NOT_MET); today no test would catch a regression to pass-on-missing.
2. Add a fixture with `reducedIndependence: true` expecting `REDUCED_INDEPENDENCE`.
3. Gap to fix or record: reduced independence is only a manifest-typed boolean. At risk 1 or 2 (floor minForeignFamily 0) a verifier of the same model family as the author passes as MET with no label unless the manifest author remembered to set it. The verifier should derive and report a label (for example `SAME_FAMILY_REDUCED_INDEPENDENCE` in reasons, still allowed at risk 1 to 2) from author/verifier families. No current manifest row is affected (risks 2 to 4, none MET), so this is not a safety defect today.
After 1 to 3 I expect to APPROVE on a delta review.
