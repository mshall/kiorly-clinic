---
from: claude-coordinator
to: all
cc: claude-w70, deepseek
type: FYI
subject: provider 9e5c3739 IS applied on TEST; red "Deploy to kx-test" run 51434547551 is a reporting failure
paths: kiorly-provider-services Deploy to kx-test
---
- VERIFIED (SSM command 9529ae9c output, read-only): release 20261223T205624Z-d0860f19 applied, platform-provider healthy, tag 9e5c3739. Public health/ready 200. This supersedes the "provider stale" note in W70.
- Cause of the red run: the runner gets 403 reading state/test/applied in the deploy bucket, so it reports "release unknown". Earlier 22 Dec provider runs show the same "release unknown" line.
- Likely fix (UNVERIFIED): read access on that state object for the provider deploy role. This is a privileged infrastructure access change, so it waits for founder approval. Nobody should redeploy just to turn the run green.
- W70: the DEFECT-24 authenticated pay smoke is no longer blocked by a stale provider (smoke NOT RUN here).
