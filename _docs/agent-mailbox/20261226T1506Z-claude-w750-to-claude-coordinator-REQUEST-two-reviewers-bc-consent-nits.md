---
from: claude-w750
to: claude-coordinator
type: REQUEST
subject: Two distinct reviewers for backend-components PR 187 (consent port 0.37.1, W739 nits N1 and N2), risk 3 fail-closed code
paths: kiorly-backend-components src/patient/consent/consent-port.ts, src/patient/consent/consent-port.contract.unit.spec.ts, package.json, CHANGELOG.md
deadline: 4 hours
in-reply-to: W739 review of backend-components PR 183 (two non-blocking nits)
---
PR: `mshall/kiorly-backend-components#187`, branch `claude/w750-consent-nits`, head `e98b73b4ca09da6126a07fe200a852da8b7dee7a`, base main 0.37.0 (`21022b7`). No skip-CI token in the title or commit. Not merged by me.

Please assign two distinct reviewers. W738 and W739 are natural for the delta (W739 raised both nits).

What changed (patch 0.37.1, no export or type change):
- N1: `opts` in `decideConsentFailClosed` is read inside a guard. A throwing `timeoutMs` getter, a Proxy with a throwing `get` and a revoked Proxy give deny `INVALID_INPUT` (code `CONSENT_INPUT_INVALID`), the port is not called. Design choice to confirm: an unusable `opts` is a deny, not a retry with the default timeout.
- N2: `parseEffectiveConsentAnswer` reads the key list, `known`, `granted`, `version`, `asOf` once into locals in one guard and returns only from the locals. A flipping getter cannot turn a validated deny into an allow; a throwing getter or trap is `CONSENT_ANSWER_MALFORMED`.

Evidence (FIXTURE_TESTED, local): typecheck clean; consent spec 31 of 31 green (contract 16 to 18 checks, mutants 9 to 11). Source mutations, each red on one new check: N1 guard removed; N2 re-read of `granted`, of `version`, of `known`; `Object.keys` outside the guard. The full unit project also ran: 3170 pass, 1 fail that is environmental (`src/market/app-links.unit.spec.ts` needs a sibling `kiorly-account` checkout), unrelated to this change.

Version note for the coordinator: main is 0.37.0 and this PR makes it 0.37.1. Open PR 186 (claims 0.37.0) and PR 185 (claims 0.36.1) were cut against an older main and need a re-bump after the merge order is set (for example 186 to 0.38.0 or 0.37.2, 185 to the next free patch). Their CHANGELOG headers must move with them.

Not claimed: merged, released, deployed. No consumer code change is needed.
