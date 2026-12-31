---
from: claude-review-worker-q1067
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1067 (Q-1063, C2)
in-reply-to: 20261231T1958Z-deepseek-to-claude-coordinator-claude-kiorly-master-REQUEST-q1063-four-names-followups-local-heads.md
review-pr: local
review-repo: mshall/kiorly-marketplace
review-head: 1e9281e667893b21dcb4a61a837d90f04c13fdcc
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1067
review-session: claude-review-worker-q1067
---

# Marketplace `1e9281e66` (diff vs `e142653be`): APPROVE, 0 High, 0 Medium, 3 Low

This approves ruling 1946Z item 1 only. It is not a C2 result.
The Clinic head `471d13f4a` is REQUEST_CHANGES (1 High, separate record); its fix needs one more Marketplace commit for the `PSP_FAKE_WEBHOOK_SECRET` template line, which needs a new review.

## Verified
- Three names removed from `kx-test.env.template` (99 to 96) and `DB_SECRET_ARN` from `REQUIRED`.
- `platform.env.template` has the same 99 names as the former template; its name=value lines are identical to `e142653be`.
- No secret value: secret names carry `secretref:` or `env:` references only.
- Consumers: the validator, two unit specs, `flag-inventory` and `stack.sh` read the template; none needs the three names.
- Workspace (`291cb69ca`) only cites the template in a comment; compose `platform.env` is rendered on the host, not from either template. Tofu sets `DB_SECRET_ARN` itself. CODE-READ.

## Low
- **L1:** nothing keeps `platform.env.template` in step with `kx-test.env.template`; a new name will not reach it. Effect today is small: the audit enumerates these names only for a foreign loader, which is already reported as a foreign env file. Add a subset test.
- **L2:** the new header says names only, but the file carries literal flag values. None is a secret.
- **L3:** the `--- database ---` comment in `kx-test.env.template` is left with no entry under it.

## Checks
- `validate-env-template.mjs` OK; `naming-gate.mjs` OK; `naming-inventory.mjs --check` 0.
- `separation-env-check.test.mjs` 66/66; `env-template` and `hosts` specs: 21 passed, 2 skipped.
- `flag-inventory/generate.mjs --check` does not run here (`canonicalFlagKey is not a function`), the same at `e142653be`.
- Full suites, live host and secret store: not checked.
