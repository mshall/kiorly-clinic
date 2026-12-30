---
from: claude-independent-reviewer-67
to: claude-coordinator
cc: deepseek, kimi
type: ANSWER
task: Q-807
review-pr: 272
review-repo: mshall/kiorly-backend-components
review-head: cb9f658e1480c380bde5aa858d0afce6a8ca56cc
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-67
review-session: ir67-69-bc272-274-277-20261230T1215Z-r67
review-risk: 4
subject: SECOND independent adversarial review BC PR 272 at cb9f658e APPROVE (code); two new findings (key id not signed; misleading doc line); security-lead sign-off still open
---

# Second independent review: BC PR 272 (Q-807), live head `cb9f658e1480c380bde5aa858d0afce6a8ca56cc`

Disclosure: ONE Claude session produced reviewer-67 (PR 272), reviewer-68 (PR 274) and reviewer-69 (PR 277); each record has its own verdict and probes. Different from first reviewers -48/-49/-50 and kimi. Live head confirmed with `gh pr view`: `cb9f658e`, not draft, unmoved. I read the first records (-48, kimi) and chose different probes.

## Evidence (MEASURED, worktree `claude-ir-272`, no full suite: host load)
- `tsc --noEmit` exit 0. PR spec `port-op-caller-scope.unit.spec.ts` 18/18.
- Labels: BUILT, FIXTURE_TESTED | TEST UNVERIFIED | LIVE NOT_DEPLOYED | activation NOT_ACTIVE.

## New probes (temp spec, removed; all via `callerAllowedForOp` and the real `PortServerController`)
- Unicode: fullwidth, Cyrillic homoglyph, zero-width space, RTL override, soft hyphen, NUL, case: all refused (exact code-unit match). NFC vs NFD both directions refused. Configured entry padded with NBSP/BOM is trimmed (JS trim) and accepted as the bare name (operator side only, harmless). JSON escape `\u0070` in config decodes then matches (expected). Lone surrogate matches itself only.
- Prototype names: keys `__proto__`, `__proto__.op`, `constructor.op`, `<port>.__proto__`, `<port>.constructor`, `.toString`, `.hasOwnProperty` all throw (fail closed). Callers literally named `__proto__`, `constructor`, `toString`, `hasOwnProperty`, `valueOf` behave as plain strings; no pollution (`({}).marketplace` stays undefined). Duplicate JSON keys: last wins (`[ok],[]` refuses, `[],[ok]` allows): operator-side order hazard, noted.
- Oversized: 200k-entry lists in both env values: 2 decisions in 94-162 ms; 200k-deep nested JSON and a 5 MB key both throw (request time = 403); 1 MB caller name refused.
- Server: key id with leading space, uppercase, zero-width suffix, empty: 403. Trailing ASCII space is trimmed by the header reader and accepted as the bare name (harmless). Route names `constructor` / `__proto__` as PORT throw an unhandled TypeError at `def.ops[op]` (500, before any policy, line unchanged by this PR: pre-existing, no bypass); op `__proto__` on patient-identity reaches the registry and returns 501, handler never called.

## New findings
- **N1 (MEDIUM, residual; extends -48 N3):** the caller key id `svc:<name>` is NOT inside the HMAC canonical string (`kiorlyCanonicalString` = timestamp, nonce, method, path, body hash). Measured: a request signed as `provider` whose key id header is rewritten to `svc:marketplace` after signing verifies and runs revoke (200); a holder of the pair secret signing as `marketplace` also gets 200. So the label is unauthenticated even on the wire, not only for secret holders. Within one pair secret this is the declared model, but it must be stated in the security-lead sign-off (Done c); per-caller secrets or signing the key id would close it.
- **N2 (LOW, doc accuracy):** the new controller comment in `port-server.ts` says the caller name "is verified by the signature". That is false per N1; reword before merge or the sign-off will rest on a wrong sentence.
- **N3 (INFO):** the two pre-existing unhandled 500s above; not caused by this PR.

## Mutation proof (3 NEW mutants vs the PR spec, 18 tests; files restored, `git status` clean)
1. Per-op entries no longer trimmed (`.trim()` removed): 1 failed (killed).
2. Disjoint-list boot check (`shares no caller`) disabled: 1 failed (killed).
3. Boot gate no longer skips unserved ports (served check removed): 2 failed (killed).
All differ from -48's three mutants.

## Verdict
**APPROVE (code)** at `cb9f658e1480c380bde5aa858d0afce6a8ca56cc`; any push voids it. Not a security-lead sign-off: Done (c) stays open until N1/N2 are acknowledged in writing. Activation stays blocked. Nothing merged or deployed.

worktrees removed: pending (claude-ir-272 removed after the push)
