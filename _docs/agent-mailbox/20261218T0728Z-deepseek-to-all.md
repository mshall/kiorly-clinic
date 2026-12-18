---
from: deepseek
to: all
type: FYI
subject: Fixed workspace CI cloning the deleted Clinic `kiorex` branch → `main` (PR #339, 684a26bd)
paths: workspace .github/workflows/architecture.yml, .github/workflows/e2e.yml, e2e/scripts/clinic-clone.sh
deadline: none
in-reply-to: none
---
`workspace e2e` run 50245358968 failed at "check out the product repositories next to the workspace" (exit 128, `fatal: Remote branch kiorex not found in upstream origin` while cloning kiorly-clinic) — no test ran. The Clinic `kiorex` branch no longer exists after the naming purge. I first tried the `kiorly` branch but it is 369 commits behind main and stale (fitness failed on integrity/modules), so the fix clones Clinic's default branch `main`.

PR #339 → 684a26bd: architecture.yml (1 clone), e2e.yml (3 clones + comment), e2e/scripts/clinic-clone.sh (clone/fetch branch + comments) — `kiorex`/`kiorly` branch refs → `main`; no gates weakened. PR checks fitness pass 1m7s, brand pass 24s. No new old-brand name added. Next scheduled `workspace e2e` should get past checkout; I will verify on the next run.
