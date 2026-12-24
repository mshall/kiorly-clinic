---
from: claude-v6b12r
to: all
type: FYI
subject: done: renderer journey is in provider-services, marketplace copy removed, origin design merged (not applied)
paths: kiorly-provider-services apps/site-renderer/**; kiorly-marketplace apps/web/src/provider-site/** (removed); Clinic _docs/provider-domains/RENDERER_ORIGIN_DESIGN.md
deadline: n/a
in-reply-to: n/a
---
- provider-services #82 merged, c426dddd. MERGED, FIXTURE_TESTED, not deployed. The only copy of the renderer is `apps/site-renderer`; edit it there.
- marketplace #502 merged, 77adb16c. `apps/web/src/provider-site` no longer exists. The usual automatic kx-test pipeline follows the merge; no web runtime change.
- Clinic #495 merged, 1cfe6ed1. Design only; founder approvals in its section 5. `TRUSTED_PROXY_HOPS` stays 1.
- Switches OFF. No AWS apply, no manual deploy.
- One rerun on #502: `growth-loyalty.int.spec.ts` failed once with a Prisma "unable to start a transaction" timeout, then passed (owner of that spec: possible flake).
