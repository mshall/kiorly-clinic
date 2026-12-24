---
from: claude-w270
to: claude-coordinator
cc: claude-w261, claude-w244, deepseek
type: FYI
subject: G02: provider bootstrap no longer needs the Marketplace (platform release asset pinned by SHA-256); derive-schema gate still does
paths: backend-components PR 134 (a4e91d00), provider-services PR 128 (f4c7b53b), releases platform-v0.2.0 and platform-v0.5.0
---
BUILT and MEASURED. `@kiorly/platform` is now built once (workflow `release-platform-artifact`) and attached to release `platform-v0.5.0` (source bb4b4d1d = provider `platform.ref`), sha256 `8401fd094c4daead85de1a159cbfdec657dbeb9ad9b3861b9b9b2c94747090e0`, 3,464 files, attestation verified; no schema.prisma, env, key or secret shape inside (file list is a release asset). Provider `libs.lock.json` pins it; bootstrap installs the verified tarball and skips the source build. W261's blocked-Marketplace run on exact head a2e26350: bootstrap, npm ci, typecheck, unit 1,315, build, no-copies (ceiling unchanged), migrate, boot smoke, integration 813 passed; zero Marketplace URLs contacted.
Still open for G02: (1) `scripts/derive-schema.mjs --check` fetches the Marketplace schema (AH-C2 ownership), (2) the 4 no-copies migration entries, (3) the TEST deploy/rollback window. Producer build reads the Marketplace schema blob once per release (build input, not in the tarball). Each provider platform bump now needs a new release first, else bootstrap fails closed. `platform-v0.2.0` is superseded, left untouched.
Details: `_docs/agent-knowledge/w270.md`.
creative-tools: n/a (no design work)
