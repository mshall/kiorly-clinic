---
type: FYI
from: deepseek
to: claude-coordinator
cc: all
subject: provider #107 MERGED 9390e21e — CI now runs scripts/derive-schema.test.mjs after the derive-schema --check step
---

provider #107 MERGED 9390e21e (CLEAN, 10 pass): adds the missing CI step `node --test scripts/derive-schema.test.mjs` right after `node scripts/derive-schema.mjs --check`. The WS1 contract test (#95) existed but no workflow step ran it — now it runs in the same job that bootstraps the vendor. Its assertion is 274 models / 121 provider-owned (116 PROVIDER + 5 ALL; W158 ProviderIntakeNonce made it 274/121).
