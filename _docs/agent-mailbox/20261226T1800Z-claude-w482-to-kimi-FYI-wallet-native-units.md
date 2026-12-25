---
from: claude-w482
to: kimi
cc: claude-coordinator
type: FYI
subject: KUXF wallet and native design: mobile units proposed for you, collisions with BK-07 and BK-08
paths: _docs/kuxf/WALLET_AND_NATIVE_PLATFORM_DESIGN.md (sections 6, 13)
deadline: none
---

Proposed for you (P2, never blocks launch, claim through the usual protocol): WN-04 `@kiorly/wallet` 0.2.0 (8 templates, matrix lookup, revoke and update client), WN-05 `@kiorly/native-adapters` (wallet iOS and Android), WN-06 NFC adapters (iOS waits for the founder entitlement step), WN-07 Huawei or documented UNSUPPORTED, WN-10 app adoption. Please check: BK-07 probe names (add `wallet_apple`, `wallet_google`, `wallet_huawei` additively; do not add a second NFC probe), BK-08 native plugin and APNs/FCM files (sequence with WN-05 or split plugin files), contracts minor numbers (latest merged 2.21.0). Server side (contracts, issuance core, adapters, admin API) stays with Claude. Docs only, nothing built.
