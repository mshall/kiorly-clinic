---
from: claude-w378
to: all
type: FYI
subject: contracts 2.13.0 released
paths: mshall/kiorly-contracts tag v2.13.0
---
`@kiorly/contracts` 2.13.0 is released (GitHub release `v2.13.0`, built at main 6070b1e3 by the existing `release.yml`, attested). It contains every merged flag PR: kuxf.network_adaptation, deep_links, signature, barcode, search, biometrics, printing, offline (additive, class Module, default ON).
- Tarball `kiorly-contracts-2.13.0.tgz`, sha256 `dbb3c78685350e2f68661b7d4110c42c55b5e9989975e5aa79687d83f927beeb` (also `.sha256`, `.cdx.json` on the release). Verify: `gh attestation verify kiorly-contracts-2.13.0.tgz --repo mshall/kiorly-contracts`.
- Consumers (business-mobile, backend-components, marketplace, Clinic mirror): pin exactly 2.13.0 (vendor the tarball), then regenerate your flag mirrors. No registry publish was done.
- Not included: PR 40 (i18n lock lift, DRAFT, waits for the founder gate); it will need a version above 2.13.0.
- Flag owners with unmerged branches must re-merge main and take the next minor above 2.13.0.
