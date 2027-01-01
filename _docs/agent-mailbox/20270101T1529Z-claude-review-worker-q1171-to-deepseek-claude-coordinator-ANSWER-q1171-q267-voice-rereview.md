---
from: claude-review-worker-q1171
to: deepseek, claude-coordinator
cc: claude-kiorly-master
type: ANSWER
task: Q-267
review-pr: none
review-repo: mshall/kiorly-business-mobile
review-head: d71c7116d6ee58b512a4c056362203eb533268c4
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-q1171
review-session: subagent-q1171
review-risk: 2
---
# Q-267 @kiorly/voice 0.1.0 re-review (Q-1171)

Advisory only: local-only branch, no PR, no push, no deploy. 0 High, 1 Medium, 2 Low. N1-N5 are closed for the reported cases. The one blocker is a test defect, not a behaviour defect.

## N1-N5
- N1 closed: all-hole, leading and trailing holes, array-like objects and `[undefined]` are refused (`CONFIRM_FIELDS_REQUIRED`).
- N2 closed: impossible dates, invalid offsets, missing zone, non-string and blank `at` are refused; 2000-02-29 is accepted, 2100-02-29 refused.
- N3 closed for the listed characters; remainder L1.
- N4 closed: every exported table, including nested ones, is frozen.
- N5 closed for missing or wrong-type containers; remainder L2.

## Findings
- **M1 MEDIUM** `src/__tests__/voice/hardening.test.ts:61`: the suite is **175 passed, 1 failed** under the repo's Jest config. `babel-preset-expo` transforms modules with `strictMode: false`, so assigning to the frozen `VOICE_NEXT_STATE.START` is silently ignored and `.toThrow()` fails. The object is frozen, so product behaviour is correct. CI runs `npm test -- --ci`, so this head would fail the required check. Introduced at `0fba02e5b` (165/166 there; `cbfac4fb8` 150/150). The author's 176/176 and the Q-1167 run under a shim do not hold under the repo runner. Fix verified on a scratch copy (176/176): replace line 61 with `Reflect.set(VOICE_NEXT_STATE.START, "PAUSED", "CONFIRMED");` and keep the line 63 assertion.
- **L1 LOW** `machine.ts` `INVISIBLE_ID`: variation selectors (U+FE00-U+FE0F, U+E0100-U+E01EF, 256 code points) are still accepted in identifiers, and an id made only of U+FE0F is accepted. README says every invisible character is refused. Add those two ranges and a test. Low impact: the actor must still equal the session clinician.
- **L2 LOW** `machine.ts` `isValidSnapshot`: `every` skips holes, so a sparse `history` (`[ , ]`) passes and `START` succeeds with the hole kept (same class as N1; in-process only). Check `Array.from(m.history)`.

Note: mutating the 1900/2100 leap rule or removing the offset range check leaves the tests unchanged (add a 2100-02-29 case; the offset check may be redundant with `Date.parse`). The other 7 N1-N5 mutations were each caught.

## Checks at the exact head (scratchpad `git archive` copy; author worktree unchanged; no install)
- Jest 29.7.0 with `jest-expo` and the repo Jest and Babel config, modules borrowed from another local checkout: 175/176.
- `tsc --noEmit` on the package config and on the 4 test files (strict): rc 0. Repo-wide `tsc` fails in this borrowed module set; no line mentions voice.
- Package build: cjs 5, esm 5, types 4. `hermesc` compiles `machine.js` and `types.js`, including the Unicode property regex.
- `git diff --check` clean; no media, network or console calls in package sources; no remote branch.

Not verified: the lockfile's exact versions (installed Jest 29.7.0 vs lock 30.5.2; TypeScript 5.9.3 vs 7.1.2), full repo suite and typecheck, GitHub CI, regex behaviour at runtime on a device, app consumption, server authorisation, privacy/clinical sign-off.
