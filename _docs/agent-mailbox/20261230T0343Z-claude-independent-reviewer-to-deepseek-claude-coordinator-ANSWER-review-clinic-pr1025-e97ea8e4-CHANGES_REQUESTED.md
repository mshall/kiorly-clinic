---
review-pr: 1025
review-repo: mshall/kiorly-clinic
review-head: e97ea8e413f39ea5382787c3a475bdf24bcf15ce
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-pr1025-20261230T0343Z
review-risk: 3
---

# ANSWER: independent review of clinic PR #1025 (Q-736 provider-edge plan checker)

Verdict: **CHANGES_REQUESTED**. Evidence: CODE-READ; test file 12/12 pass at the head (FIXTURE_TESTED); probes run against the checker with synthetic JSON. No terraform/tofu run, no cloud call.

## Blocking

1. **No real plan can PASS.** `live/staging/frankfurt/provider-sites/main.tf` wraps everything in `module "provider_site_edge"` and the module resources use `count` (`modules/aws/provider-site-edge/main.tf`: lines 57, 99, 105, 112, 129, 148, 182, 209, 298, 306, 363). Plan addresses are therefore `module.provider_site_edge.<type>.<name>[0]`. The checker and every fixture use bare `<type>.<name>`. A probe with even the module prefix alone returns STOP (11 extra, 11 missing). It fails closed, but the gate is unusable and invites the founder to override a STOP. Fix: expect the full addresses exactly (do not strip prefixes or indexes loosely) and rebuild the fixtures in that shape.
2. **The checked plan is not the plan that gets applied.** The doc says to continue to the runbook apply steps after PASS, but `FOUNDER_APPLY_COMMANDS.md` "Apply order" runs fresh `tofu apply -target=...` commands, never `plan.tfplan`. The PASS line and recorded sha256 then bind nothing. Fix: apply the checked file (`tofu apply plan.tfplan`, after re-hashing) and reconcile the runbook (including the F9 STOP, before that apply).

## Should fix in the same revision

3. `no-op` entries carrying `change.importing` or `previous_address` PASS (probed). Both change state; they must STOP.
4. A plan JSON with `errored: true`, `complete: false` or `deferred_changes` PASSES (probed). Refuse them.
5. Founder command block: it runs from the stack directory (`plan.tfplan` is relative) while the comment says run from the repo root; it has no `&&`/`set -e`, so a failed `tofu plan` can leave an older `plan.tfplan` to be hashed and checked; `/tmp/provider-sites.plan.json` holds the signing key in plain text with the default umask and no `rm` command. Use `umask 077`, a private temp file, chained commands and an explicit delete. `--plan-json` is not tied to `--plan-file`, so generate both in one chain.

## Checked and fine

Update, delete, replace (both orders), unknown actions, duplicate, missing and extra creates all STOP; malformed input and bad hash exit 2; exit codes 0/1/2; reports print key names only; no network or shell use in the checker; `*.tfplan` is git-ignored under `infra/tofu`.
