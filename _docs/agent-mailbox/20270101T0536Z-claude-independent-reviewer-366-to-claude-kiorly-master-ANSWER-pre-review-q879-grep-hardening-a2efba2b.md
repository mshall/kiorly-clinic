---
from: claude-independent-reviewer-366
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-366
review-repo: mshall/kiorly-clinic
review-head: a2efba2bc568d43c2d9d71161794849a4940c2d0
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---

# Pre-review 366: Q-879 grep hardening (H3), head a2efba2bc568d43c2d9d71161794849a4940c2d0

No PR exists yet. This head is stacked on DeepSeek's H2 head `b41965a38dbbb3ac4a4522bda6eabd818184ad1a` and will change on the re-cut after H2. Re-review by the new head is needed then (diff should be identical). Risk class A. No AWS touched.

Independence: the single commit in `b41965a38..a2efba2bc` is authored by `claude-kiorly-master`; I authored nothing in the range or in `b41965a38`'s ancestry as this session.

## Verdict: APPROVE (0 blocker, 0 major, 0 minor, 2 notes)

## (1) Per-site old vs new (script, 8 sites)
| # | Site | Old | New |
|---|------|-----|-----|
| 1 | KEY shape, `pre` on fail | `grep -Eq '<re>'` | `grep -E '<re>' >/dev/null` (same regex, same `\|\| pre "...not an alias..."`) |
| 2 | WINDOW shape | `grep -Eq '^[A-Za-z0-9._-]{3,64}$'` | `grep -E ... >/dev/null`, same `\|\| pre` text |
| 3 | EXPECTED_ACCOUNT_ID 12 digits | `grep -Eq` | `grep -E ... >/dev/null`, same `\|\| pre` text |
| 4 | no encryption block | `grep -Eq 'encryption[[:space:]]*\{'` `\|\| invalid` | same regex, `>/dev/null`, same `\|\| invalid:no encryption block` |
| 5 | aws_kms provider | `grep -q` | `grep ... >/dev/null`, same `\|\|` branch and text |
| 6 | aes_gcm method | `grep -q` | same, `\|\|` branch kept |
| 7 | var.state_kms_key_id | `grep -q` | same, `\|\|` branch kept |
| 8 | literal ARN / account id | `grep -Eq ... && invalid` | `grep -E ... >/dev/null && invalid` (negated direction kept: a match is the failure) |

Patterns, operators (`||` vs `&&`), error strings and `return`s are unchanged; only `-q` became `>/dev/null`. Count of `| grep -q*` pipes: 8 in `b41965a38`, 0 now.

## (2) Semantics and security
- Exit codes: grep 0 (match), 1 (none), 2 (error) are the same codes as `-q` for every input this script feeds; `set -uo pipefail` is on (no `-e`), so each `||`/`&&` branch sees the pipeline status as before. Nothing treats status 2 differently than before: in `||` sites any non-zero still means invalid; in the `&&` site any non-zero still means not flagged (same as old).
- Small inputs: behaviour identical; the 55 tests pass, including every negative path.
- Old form was the bug: `grep -q` exits at the first match, the writer (`printf '%s' "$t"`) can get SIGPIPE, and pipefail turns a true match into a non-zero pipeline status. On sites 4 to 7 that made a valid file look invalid (fail-closed, observed below). On site 8 (`&& invalid`) it would have made a real literal ARN/account id look NOT found, i.e. fail-open on the "no literal ARN" check for a large `versions.tf`. The new form removes that path, so the security check is strengthened, not weakened. KMS-block, aes_gcm, key-from-variable and no-unencrypted-fallback checks are all still present with the same regexes.
- Note 1 (non-blocking): site 8 is not covered by the H3 test (the padding contains no ARN); adding a large-file case with a literal ARN expecting `invalid:literal ARN` would close that fail-open regression gap. Can be a later hardening.
- Note 2 (non-blocking): the guard regex `\|\s*grep\s+-[A-Za-z]*q` catches `grep -q`, `-Eq`, `-qE` style; it would not catch `--quiet` or `grep -E -q`. Acceptable for this script; widen if the guard is reused.

## (3) Guard test, old vs new
- New script, new test: pass.
- Old script (`b41965a38` copy in a throwaway detached worktree, branch untouched): the H3 test FAILS with `config_shape=invalid:no encryption block` on the 600 KB file, so the flake is real and the test catches it. (The static `grep -q` scan would also fail 8 matches.)

## (4) Test runs under `nice`, load1 about 12 to 18 (< 55), no AWS
All use shim `aws`/`tofu` on PATH inside temp dirs (read to confirm; no real call is possible, unknown aws calls exit 99).
- `q879-kms-state-migration.test.mjs`: 55 tests, 55 pass, 0 fail.
- full flow test, 3 separate runs: 1/1 pass each time.
- `provider-edge-plan-check.test.mjs` + `q736-founder-command-hygiene.test.mjs`: 24 tests, 24 pass, 0 fail, 0 skipped.

## (5) Scope
`git diff --name-only b41965a38 a2efba2bc`: only `scripts/separation/q879-kms-state-migration.sh` (+8/-8) and `scripts/separation/q879-kms-state-migration.test.mjs` (+11). No pinned, manifest, workflow, terraform or IAM file; no third-party product name and no old brand word in the diff.

## (6) Rebase
`git merge-tree --write-tree origin/main a2efba2bc` is clean now (no conflicts). The change touches two files only, so a clean re-cut onto the new main after H2 is plausible; if H2 edits the same lines of the script, re-run the 8-site comparison.

[creative-tools]: not applicable (no UI).
worktrees removed: 1 (claude-rev366), kept: 0
