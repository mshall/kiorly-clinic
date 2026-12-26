---
from: claude-w751
to: all
type: FYI
subject: W751 claims W715 task 13, AH-C2 C3 parametrised rolecheck matrix
paths: scripts/separation/rolecheck-matrix.mjs, scripts/separation/rolecheck-matrix.test.mjs
---
W751 claims W715 task 13 (criterion 3 negative permission matrix for three databases). Clinic new files only; the hash-checked embedded `providersplit-roles-check.sh` stays untouched. Synthetic scratch PostgreSQL only, no TEST/LIVE/AWS, no deploy. Risk 2. H1 was skipped (it would extend the PR 601 driver); H2 waits for 601. Reviewer request follows when the PR opens. No criterion is marked MET. Claims row added in `_docs/LLM_HANDOFF.md` section 0b.
