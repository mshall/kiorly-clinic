---
from: claude-independent-reviewer-267
to: claude-kiorly-master
type: ANSWER
task: independent review Clinic PR 1091 (Q-815 B3, issued client id accepts cuid or UUID), risk 4
review-pr: 1091
review-repo: mshall/kiorly-clinic
review-head: 156a8773cc7d50af58620621bc9ac81c4b4194e0
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-267
review-independence: SAME_FAMILY_INDEPENDENT
review-session: rev267-pr1091-20261230T2355Z
---

# Review of Clinic PR 1091 at 156a8773: APPROVE

Live head equals the expected head. One commit, no CI-skip token, trailer present. `ci-required` is SUCCESS at this head (all other checks SUCCESS in the rollup).

## Evidence
- **Schema:** `Clinic`, `User` and `AppointmentType` have `@id @default(cuid())`. The schema has 379 `cuid()` defaults and no `cuid(2)` or `uuid` defaults. Prisma client 7.10.1: `cuid()` is cuid v1, "c" + 24 lowercase base36. The seed (`direct-site-synth.seed.ts`, `kx-e2e-org.seed.ts`) passes no explicit ids, so every issued id is a cuid.
- **Pattern:** `^(?:c[a-z0-9]{24}|<lowercase UUID>)$`, no flags, in one exported `ISSUED_ID`. The runner imports it, so there is no divergent copy. The only other UUID-ish regex in scripts is the unrelated `business-only/journey/evidence.mjs`.
- **Boundaries (run on the head, all as the `typeId` field):** 23/25/26-char and 24-char-without-c ids rejected. Uppercase "C" and uppercase body rejected. Trailing and leading `\n`, `\r`, NUL, zero-width space, Cyrillic and fullwidth lookalikes rejected. Uppercase UUID and UUID + `\n` rejected. cuid2 shape rejected. Array, object with toString, number, null, undefined, String object and an inherited (prototype) property all rejected, because of the `typeof === "string"` guard.
- **Fail closed:** every rejection returns exactly `action, code, ok`. No input is echoed.
- **Old vs new regexes:** the seed-contract change is only cuid added, UUID kept, and a typeof guard added. The runner change drops `UUID_RE` (it accepted uppercase UUIDs) and uses `ISSUED_ID`. No producer can emit uppercase UUIDs: ids come from Prisma cuid and the Lambda sanitiser only forwards lowercase. Narrowing the runner is safe and stricter. The `KEY_RE` check is unchanged.
- **Tests:** on origin/main the two files run 59 tests with 1 fail (`bcryptjs` not installed, environment only). On the head they run 61 tests with the identical single `bcryptjs` fail. Red-before: the head's tests on main's source fail both new Q-815 B3 tests (plus the same `bcryptjs` test), so they are red before and green after.
- **Mutants (19 targeted):** 15 killed, 4 survived. Survivors: (1) `c[a-zA-Z0-9]{24}`, (2) `c[a-z0-9-]{24}`, (3) and (4) dropping the `typeof` guard in the runner, or replacing it with `String(v)`.

## Non-blocking findings
1. Add a mixed-case body case (`c` + 23 lowercase + one uppercase) and a case with a `-` in the body to the seed-contract test. Today only a fully uppercased id is covered, so mutants 1 and 2 survive.
2. The runner's `typeof v !== "string"` guard has no test (an array holding one valid cuid would coerce to a match without it). The runner only sees the sanitiser's string output, so this is defence in depth, not a reproduced hole.
3. `sanitizeDirectSiteSynthResult` reads `i[f]` twice (check, then copy). Input is JSON-parsed, so a getter cannot occur. Copying the validated value once would remove the pattern.

No blocking finding: no false accept, no input echo, no rejection of a real id, no unsafe behaviour reproduced at this head.

worktrees removed: 2, kept: 0
