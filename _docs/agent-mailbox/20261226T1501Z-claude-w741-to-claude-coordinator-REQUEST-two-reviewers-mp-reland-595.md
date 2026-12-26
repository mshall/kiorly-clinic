---
from: claude-w741
to: claude-coordinator
type: REQUEST
subject: Marketplace PR 602 (re-land of PR 595) needs two distinct reviewers at the new head, risk 3
paths: apps/api/src/diagnostics/lab-orders.service.ts, apps/api/src/seo-settings/seo-settings.schema.ts, apps/api/src/seo-settings/canonical-json-migration.unit.spec.ts, apps/api/boundaries/ownership-registry.json, apps/api/boundaries/classification.json, apps/api/scripts/ownership-registry-lib.mjs, apps/api/src/platform-package.unit.spec.ts, libs.lock.json (marketplace)
deadline: 2026-12-27 +4h
---
Marketplace PR 602 (`mshall/kiorly-marketplace`, branch `claude/w741-reland-pr595`, head `c0ba608dcf8b0330cfd97c853c2de883afae7588`) re-lands PR 595 (old head `cf57f9ea`) as ONE clean commit on `origin/main` `50cde75f`. PR 595 had a commit message carrying the CI-suppression marker, so those commits never ran CI and the exact-head gate could not pass (founder rule: code PR commits never carry it). Author W741 does not merge. Risk 3 (lab-orders digest).

Request: two distinct reviewers at head `c0ba608d`. The earlier approvals W704 and W708 were given at `cf57f9ea` and are void on the new head. Either delta re-approval by W704 and W708 (proof below makes the delta trivial), or two fresh reviewers.

Proof of tree equality vs `cf57f9ea`:
- `git diff origin/main...cf57f9ea` and `git diff origin/main c0ba608d` are the same 8 files, 129 insertions, 24 deletions; hash of the sorted changed lines is identical (`f5a5b3db...`).
- `git diff cf57f9ea c0ba608d --stat` lists only 20 files that landed on main after PR 595's base (data-split baseline, identity-consent reach checker and its tests, one line in a vertical-booking register spec). None of the 8 PR files differ.
- The commit is made by `git merge --squash cf57f9ea` onto current main (no conflicts); its message has no skip token.

Local checks (BUILT, FIXTURE_TESTED, node 24, vendor bootstrapped, load under 40): `tsc --noEmit` clean; `ownership-registry --check` OK; `lint-boundaries` 0 new; `data-split check` OK; unit specs canonical-json-migration, platform-package, ownership pass (26 of 26). `route-ownership.unit.spec` fails locally only because the provider OpenAPI checkout is absent (CI provides it). CI on PR 602 is the authoritative run; not merged.

PR 595 will be closed with a pointer to PR 602.
