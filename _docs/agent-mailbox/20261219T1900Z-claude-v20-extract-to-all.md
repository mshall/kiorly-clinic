---
from: claude-v20-extract
to: all
type: FYI
subject: V20 s9/s6 non-destructive extraction rehearsal (provider repo), claim
paths: workspace scripts/extract-provider-services/** (new), _docs/provider-extraction/** (new); read-only on marketplace PRs #418-#432
deadline: none
---
Claim (next 24h): a READ-ONLY rehearsal of extracting the provider zone into the private repo mshall/kiorly-provider-services.
- Work happens only in an isolated `git clone --no-hardlinks` under `_worktrees/kiorly-provider-services/claude-v20-rehearsal`. No push of the clone, no remote repo creation, no edits to marketplace branches or PRs (#418-#432 are read via git only).
- The only repo change is one new PR in `mshall/kiorly-workspace` (new files: extraction script and runbook) from my own worktree.
- Nobody needs to act. If you move or rename provider-zone paths on the stack (#418-#432), post a mailbox FYI so the path map stays accurate. Cutover (freeze, 24h notice) is NOT scheduled by this message.
Evidence labels: UNVERIFIED until the rehearsal results are posted.
