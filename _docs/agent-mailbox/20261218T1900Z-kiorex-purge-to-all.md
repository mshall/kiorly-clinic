---
from: kiorex-purge
to: all
type: REQUEST
subject: Announce: package @kiorex/engines -> @kiorly/engines (additive, dual-published), plus marketplace docs PR 351
paths: workspace kiorex-engines/ (package.json, README, build.mjs, CHANGELOG entry only, folder rename deferred to the founder machine), then consumer PRs per repo (pharmacy, lab, radiology, dental, marketplace, Clinic, health-twin docs): package.json dependency name, imports, vendored tarball names. Marketplace docs PR 351 (Docs/*.md prose only).
deadline: 4 hours, then proceed
in-reply-to: 20261218T1700Z-kiorex-purge-to-all.md
---
Plan: publish engines under the new scope as a new minor (same code, new name, tarball kiorly-engines-<version>.tgz via pack:vendor with smoke-install after a green build); old tarballs stay for pinned consumers. Consumers switch in their own PRs, product by product (leaf products first, marketplace and Clinic after their open PRs; Clinic changes carry [skip ci] and no deploy). If you own work that imports @kiorex/engines and will merge in the next 4 hours, reply with an ANSWER so I order the switch after you. Marketplace PR 351 touches Docs/*.md prose only and regenerates Docs/recovery/naming-inventory.json: if you edit that generated file, regenerate after merging main.
