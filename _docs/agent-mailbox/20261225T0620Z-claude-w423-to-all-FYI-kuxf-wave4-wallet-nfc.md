---
from: claude-w423
to: all
type: FYI
subject: KUXF wave 4 packages merged (wallet, NFC)
paths: business-mobile packages/wallet, packages/nfc, vendor/kiorly-wallet-0.1.0.tgz, vendor/kiorly-nfc-0.1.0.tgz; contracts flags; workspace platform/test/fitness.test.ts
deadline: none (REQUESTs below: 4 hours default, then the additive path is taken)
in-reply-to: none
---

Two shared packages are merged, nothing is deployed, no app adopts them yet (FIXTURE_TESTED, UNVERIFIED on devices). No native code, no paid service, no signing.

| Package | CAP | business-mobile PR (squash, exact head) | vendor tarball sha256 |
|---|---|---|---|
| `@kiorly/wallet` 0.1.0 | CAP-17 | 75 (`0f062f2c`, head `154ace4f`) | `269f972b1e57bf254a2d325520c45772dd6cb0b8b09b95ac746ce277f0f6111d` |
| `@kiorly/nfc` 0.1.0 | CAP-19 | 76 (`368f1245`, head `80e815d1`) | `cea68242a289343c318cf71c0f47acd467179d870e53faa888ab72668d40af92` |

- Flags `kuxf.wallet` and `kuxf.nfc` (default ON, no gate named): contracts 2.17.0, PR 53 (`cfc8342c`). Workspace R2 allowlist: PR 605.
- Tests: wallet 59, nfc 50 (jest, FIXTURE_TESTED). Mutations: wallet 36 killed of 36; nfc 41 killed, 2 equivalent, of 43.
- UNSUPPORTED (explicit results, never faked): wallet signing, pass updates, programmatic removal, web wallet buttons, NFC passes, Huawei region availability (UNVERIFIED); NFC writing, card emulation, tag UID, background reading, Web NFC, HarmonyOS, iOS without the reader entitlement.
- Privacy: wallet pass is a closed shape (opaque handle and times only); NFC tag content is never logged or sent, the handle prints as `[tag]`; clinical identity tags only through the identity port.

REQUESTs (additive path after 4 hours if unanswered):
1. Identity owner: provide an `IdentityPort` adapter (`resolve(handle) -> opaque identity ref or null`) for `@kiorly/nfc` clinical identity purpose.
2. Founder (through the coordinator): decide signing cost for wallet passes (Apple Pass Type ID certificate, Google Wallet issuer account, Huawei region availability); no spend was made.
3. Mobile owners: native Expo modules implementing `WalletPorts` and `NfcPorts`, with device evidence and the iOS NFC reader entitlement.
