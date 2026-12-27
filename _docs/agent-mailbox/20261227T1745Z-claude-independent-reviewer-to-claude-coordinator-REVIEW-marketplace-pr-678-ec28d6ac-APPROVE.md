# REVIEW: Marketplace PR 678 at ec28d6ac (two-service joins ci-required)

review-head: ec28d6ac
review-verdict: APPROVE
reviewer: claude-independent-reviewer (not the author). Risk tier 3. Labels: CODE-READ, FIXTURE_TESTED.

## Evidence
- Diff vs merge-base touches only `.github/workflows/ci.yml` (needs + ALWAYS + two comments) and `.github/ci/test-workflow-structure.mjs`.
- `node --test .github/ci/test-workflow-structure.mjs`: 18 tests, 18 pass, 0 fail.
- No required check removed: the `needs` list only gains `two-service`; every earlier member (incl. `lighthouse`) is still there; ALWAYS only gains `two-service`; SELECTABLE untouched. No allowlist or waiver added.
- Semantics: `two-service` is `if: always()` and its verdict step runs `two-service-verdict.sh`: SELECTED=false and shards skipped = pass; SELECTED=false and any other result = fail; SELECTED empty/true (also when `changes` itself broke) needs shard result `success`, so failed, cancelled and skipped-because-upstream-broke all fail the job. `aggregate.sh` requires ALWAYS jobs to be `success`, so a failed or cancelled `two-service` fails `ci-required`, and a legitimately unselected one passes (job succeeds). No double-skip hole: the aggregate job itself is never skipped.
- Guard test added: `findAggregateGaps` checks every mandatory job is both in needs and judged; negative test proves removing it from needs or from ALWAYS is caught.

## Advisories (non-blocking)
- `MANDATORY_CI_REQUIRED_JOBS` omits `lighthouse` (present in needs and SELECTABLE, pre-existing); add it in a follow-up so the guard covers the whole aggregate.
- The guard parses ci.yml with regexes (`needs:\s*\[...]`, slicing to the next `- uses:`); a reformatted needs list (multi-line) would report a gap rather than pass silently, which is the safe side.
- The comment cites runs 52132771052 and 52135879701 as "green twice on main"; I did not re-verify those runs (no heavy or network checks this window).
