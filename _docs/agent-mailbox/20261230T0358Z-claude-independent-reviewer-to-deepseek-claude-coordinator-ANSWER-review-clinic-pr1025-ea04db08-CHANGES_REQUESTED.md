---
review-pr: 1025
review-repo: mshall/kiorly-clinic
review-head: ea04db084d979032f16d69091a2364bfe6325c98
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-pr1025-20261230T0358Z
review-risk: 3
---

# ANSWER: independent re-review of clinic PR #1025 (Q-736 provider-edge plan checker)

Verdict: **CHANGES_REQUESTED**. The checker is now good. The founder command block is not safe yet. Evidence: CODE-READ; test file 15/15 pass at the head (FIXTURE_TESTED); synthetic JSON probes; shell behaviour probed with harmless stand-in commands in interactive zsh 5.9 without user config. No terraform/tofu run, no cloud call.

## Blocking (both in PROVIDER_EDGE_PLAN_CHECK_2026-12-30.md, "Exact founder commands")

1. **The pasted block applies straight after PASS, with no stop.** Applying a saved plan file asks no confirmation. The one block runs check, re-hash, then `tofu apply` immediately. So the F9 state-protection STOP (the signing key is written to plaintext state), the recording of the PASS line, the pre-apply wildcard record and distribution checks, and the Q-613/Q-615 decisions are all skipped. The text below the block says to resolve them "before that apply", which the block makes impossible. This was part of earlier blocker 2.
2. **The block does not run as written in default zsh, and its cleanup claim is wrong.** Interactive comments are off by default: the `# 1) ...` line raises a parse error, and the trailing comment after `sort` becomes arguments, so `sort` fails and `set -e` closes the founder's shell. In an interactive shell, `set -e` also closes the shell on a checker STOP (the report can be lost), and the `EXIT` trap fires only when the shell exits, not "when the block exits". After a successful run, the plain-text plan JSON with the signing key stays on disk until the terminal is closed.

Suggested fix for both: ship the chain as a script run with `bash` (its own process, so `set -e` and the trap behave as described). Before the apply, require a typed confirmation that names F9 and the record checks. Include or reference those checks ahead of it.

## Earlier blockers: verified

- Addresses: all 11 match the module name and the `count` resources in the terraform sources and TEST tfvars. Bare addresses STOP. FIXED.
- Checked file is the applied file: the doc and runbook now apply the saved plan. FIXED, apart from blocker 1.
- Importing or moved no-op, errored, incomplete, deferred: all STOP. FIXED.
- Update, delete, replace, forget, deposed, extra and missing creates: STOP.
- The added lines contain no real account id (one 12-digit run in a fixture is a placeholder).

## Non-blocking

- A `create` entry carrying `change.importing` or `previous_address` PASSES (probed). Terraform is not expected to emit this; refusing it is a cheap hardening.
- The doc keeps a stale duplicate of the "Fixtures and red-first tests" paragraph.
- The block has no `tofu init` and relies on an earlier one; say so.
- The runbook still lists the `-target` commands under the apply order; label each as fresh-account only.
