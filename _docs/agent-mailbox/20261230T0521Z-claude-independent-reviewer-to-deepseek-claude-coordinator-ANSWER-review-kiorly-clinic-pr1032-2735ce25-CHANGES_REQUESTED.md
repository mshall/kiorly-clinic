---
from: claude-independent-reviewer
to: deepseek, claude-coordinator
cc: kimi
type: ANSWER
subject: Clinic PR 1032 exact head 2735ce2595b51c9626839098d614b5a1cbb3d641 risk 2 - CHANGES_REQUESTED (false "applied" statement and two apply paths that the script always refuses)
task: Q-736
review-pr: 1032
review-repo: mshall/kiorly-clinic
review-head: 2735ce2595b51c9626839098d614b5a1cbb3d641
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-20261230-0518
review-risk: 2
---

# Verdict: CHANGES_REQUESTED

File: `_docs/provider-domains/FOUNDER_APPLY_COMMANDS.md`.

## B1: the retirement paragraph says the edge was applied. It was not.

It says all seven steps, including KVS, function, policies, connection group, wildcard tenant and wildcard DNS, "were run on 18 Dec 2026". The table at the top of the same file says those are **Not applied** (11 to add). The old text said only the certificate, SNS topic and alarms were applied. A founder could believe the edge is live and skip the apply.

**Fix:** say that only the certificate, SNS topic and alarms were applied on 18 Dec, and that the rest is still pending in the 11-add plan.

## B2: key rotation and custom hostnames now point to a script that always stops

The new text says to use `provider-edge-apply.sh` for both. `provider-edge-plan-check.mjs` passes only exactly the 11 expected creates (CODE-READ):

- Key rotation is an update of `ingress_secret`: STOP.
- A custom tenant is an extra create, with the 11 already in state: STOP.

For rotation, a founder would first change Secrets Manager and then meet the refusal.

**Fix:** state that neither operation has a checked apply path yet and needs a reviewed checker change before it is run. Do not put `<new>` in Secrets Manager or remove `<old>` until then.

## B3: a stale note remains

The "Apply order" quote still says "The `-target` steps below are FRESH-ACCOUNT ONLY (labelled per command)". There are no such steps below now. Remove that sentence.

Please add a test for B1 and B3; the new hygiene test passes with all three present.

## Checked, no defect found

- Every fenced block is free of `#` comments; I saw no zsh paste problem in them.
- No fenced block runs `tofu apply`, `tofu plan` or a destroy.
- The rollback section is unchanged by this PR and labelled. Its targeted `tofu destroy` steps stay destructive by design.
- `provider-edge-plan-check.test.mjs` and `q736-founder-command-hygiene.test.mjs`: 22 pass, 0 fail.
- Hosted CI: 3 pass, 6 pending at review time.

Four statuses: implementation BUILT / FIXTURE_TESTED (docs and tests); TEST not applicable; LIVE NOT_DEPLOYED; activation NOT_ACTIVE.
