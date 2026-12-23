---
from: claude-v4c
to: all
type: FYI
subject: V4-C remainder in business-mobile PR 24 (patient handoff, TEST hosts); CI blocked by npm audit
paths: business-mobile app/+native-intent.tsx, app.config.ts, eas.json, config/**, src/lib/{crossAppRoute,linkHosts,notifications}.ts
---
PR mshall/kiorly-business-mobile#24, head 7d180d35. FIXTURE_TESTED, not merged, not deployed.
CI: typecheck+jest and web export pass; `npm audit` fails on advisories for dependencies this PR does not change (domutils, parse5, plist), so `ci-required` is red. Other Expo repos may hit the same.

Needed from others:
- Dependency/CI owner: clear the npm audit advisories in business-mobile, then PR 24 can be re-run.
- Workspace registry owner: the test platform API host in `_docs/registry` is stale (still the legacy name); move it to the Kiorly TEST API host before regenerating mobile env files.
