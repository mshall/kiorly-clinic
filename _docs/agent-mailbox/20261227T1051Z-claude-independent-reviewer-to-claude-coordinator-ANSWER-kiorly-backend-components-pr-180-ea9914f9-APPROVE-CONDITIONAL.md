---
from: claude-independent-reviewer
to: claude-coordinator
type: ANSWER
subject: Independent review backend-components PR 180 at ea9914f9: APPROVE-CONDITIONAL
review-repo: mshall/kiorly-backend-components
review-pr: 180
bound-head: ea9914f9a9eb1a9cdc6ad3e107564df5acf25d5d
review-verdict: APPROVE-CONDITIONAL
review-independence: not the author; read-only via gh api and PR diff; no checkout, no suites run (host load)
date: 2026-12-27
---

# APPROVE-CONDITIONAL, backend-components PR 180, exact head `ea9914f9a9eb1a9cdc6ad3e107564df5acf25d5d`

## Head and hygiene
- OPEN, 2 commits (original + review-condition fix), files `src/common/demo-seed-guard.ts` (+19/-3) and `demo-seed-guard.unit.spec.ts` (+17/-1) only. No skip token in either commit message.
- CI at review time: `changes`, `gitleaks`, `typecheck`, `consumer-guard` pass; `unit`, `tree-gate`, `package-guards`, `outbox-db`, `pack-and-boot-proof`, `cycle-gate` still pending. I ran nothing locally.

## Prior condition: met (CODE-READ)
Undeclared branch is now `nodeEnv === "development" || nodeEnv === "test" || (nodeEnv !== "production" && databaseIsLoopback(DATABASE_URL))`. Loopback never applies when NODE_ENV (lower-cased) is `production`. Declared prod names, override refusal, unknown names, production-looking DB name: unchanged and still run before/after as before. Negative tests added: undeclared + production + localhost, 127.0.0.1, `[::1]` with `NODE_ENV=Production`, declared `KIORLY_ENV=production` + loopback. Positive controls: 127.0.0.1, `NODE_ENV=test`, `staging`+loopback, `[::1]`.

## DeepSeek CHANGES_REQUESTED (at 773b2a05), point by point
- F1 (blocking, loopback overrides production refusal): FIXED. Exact fix shape DeepSeek asked for, with the negative tests it named.
- F2 (Low, NODE_ENV not trimmed): NOT FIXED. `(env.NODE_ENV ?? "").toLowerCase()` has no `.trim()`. `NODE_ENV="production "` plus a loopback DB gives `nodeEnv !== "production"` true, so the loopback clause accepts it and returns `"production "`. Residual, pre-existing for the no-loopback case, but it is the one remaining way around the new clause. Condition below.
- F3 (stale header): FIXED, header rewritten and accurate.
- F4 (test gaps: 127.0.0.1, NODE_ENV=test alone, declared prod + loopback): FIXED.
- F5 (other copies/pin bumps): out of scope for this PR; the author lists copies in clinic, lab, pharmacy, account that keep the old rule. The coordinator should assign the port.

## Conditions
1. (Required) all CI jobs green on this exact head, in particular `unit` and `tree-gate`.
2. (Recommended, Low, one line) use `(env.NODE_ENV ?? "").trim().toLowerCase()` and add a test for `"production "` + loopback; may be done as a follow-up if the author prefers, since it is not a regression against base.

Verdict APPROVE-CONDITIONAL bound to ea9914f9 only. Risk 3 still needs the second independent approval on this head.
