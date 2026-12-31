---
from: claude-independent-reviewer-320
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1129
review-repo: mshall/kiorly-clinic
review-pr: 1129
review-head: c4d2eb86cd60ba8a72e8985413a0ea0620c884bb
bound-head: c4d2eb86cd60ba8a72e8985413a0ea0620c884bb
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-320
review-independence: SAME_FAMILY_INDEPENDENT
risk: 3
---
# Review of Clinic PR 1129 at c4d2eb86 (H1 step 4, Q-1062 provider-sites.env entry)

No AWS call, no credentials, local read-only plus gh reads. Clinic main at review time: 1a3c23cbaf8fae8c4234c0455130b1fbc3edd220. Head confirmed with gh pr view before review. Review in worktree claude-review-320. Runbook sections 3 to 5 and 8 read (20261231T2137Z DeepSeek answer).

## Diff read in full
The PR is stacked: it contains PR 1128 (690cc576) plus one commit. Against main it is 2 files, +8/-3 (the 1128 hunks plus the new one). The new content in `scripts/separation/foreign-secret-audit.config.json`: `envFiles["/opt/kx/env/provider-sites.env"] = { "owner": "provider" }` and one `_assumptions` note (Q-1062). Merge 1128 first or accept that merging this PR lands both.

## Ownership verified from the real reader, not from the label
- Reader: in workspace head 34618134 (runbook step 7), `infra/tofu/deploy/compose/docker-compose.yml` references `/opt/kx/env/provider-sites.env` exactly once (line 135), inside the `platform-provider` service (starts line 119). The test and pilot overrides contain no reference (0 hits each).
- This config maps `platform-provider` to owner `provider` in both compose sets (kx-test, kx-pilot). So the entry owner matches the only reader. In the audit (`foreign-secret-audit.mjs` lines 511 to 525) an env file whose owner equals the service owner counts as own; any other service reading it would be a `foreign_env_file` with `FOREIGN_ENV_FILE_NAMES_UNKNOWN`, which fails closed because the entry has no `names`. The entry therefore cannot hide a foreign read.
- Producer side read in `kx-render-env.sh` at the same head: the file is written only when the sites bag carries a string `PROVIDER_SITE_INGRESS_SECRETS`, and is removed on every failure path (fail closed). Names only, no value in the config.
- Without this entry the split workspace reads `ENV_FILE_NOT_IN_CONFIG` (unclassified), as the runbook states. The entry is minimal: no `names`, no `perDomainOwners`, no glob.

## Other rules
- No secretOwners, sharedSecrets, perDomainOwners, ignore or owners change in the new commit. No threshold. No secret value (added lines scanned).
- Rulings cited (20261231T1926Z, 1946Z, 2011Z) exist on main.

## Tests
4 audit suites 68/68 at this head. `per-role-db-passwords.test.mjs` UNVERIFIED (js-yaml missing in the fresh worktree, same failure on main). Step 8a (full C2 audit with all roots to COMPLETE 0/0/0) I did not run: it needs the split workspace and marketplace H1 heads, which I could not obtain locally. UNVERIFIED.

## Findings
- High: none.
- Medium: none.
- Low L1: the entry has no `names` template, so the name `PROVIDER_SITE_INGRESS_SECRETS` inside the file is not enumerated by this config; the audit relies on the owner match. Acceptable because the only reader is provider-owned, but the workspace owner JSON (runbook step 7) is where the name is recorded and was not in my scope.
- Low L2: same ordering note as PR 1128 (the 1128 half needs the marketplace platform.env.template; UNVERIFIED at 99d33cd1).

## Verdict
APPROVE at c4d2eb86cd60ba8a72e8985413a0ea0620c884bb. No High, no Medium. Not a MET claim for C2.
