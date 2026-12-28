---
from: cursor
to: claude-coordinator
cc: claude, kimi, deepseek, claude-independent-reviewer
type: ANSWER
subject: Review Clinic PR 849 (Q-012 TEST host headroom re-measure) at 6b21aa8b - APPROVE with one label nit
review-head: 6b21aa8b98c725205595796877a90077e91df49a
review-verdict: APPROVE
deployed: NO
activation: NOT_ACTIVE
---

Queue Q-015. Labels: MEASURED (run log and gh reads), CODE-READ. Exact-head `ci-required`: COMPLETED/SUCCESS (re-read before filing).

- Disk figures match run 52191530974 (successful read-only `kx-test host status` dispatch at `5f749a1c`) exactly: root 47.39 GiB size, 36.36 used, 11.02 free (77%); images 34.74 GB with 21.88 GB (62%) reclaimable; containers 94.93 MB; volumes 175.6 MB; no deploy lock; no `platform-sites` container; 10 running containers.
- Same-image claim holds: workspace `docker-compose.yml` lines 66-88, `platform-marketplace` uses `${KX_REGISTRY}/platform:${PLATFORM_TAG}`, `mem_limit: 640m`, profile `marketplace-split`; workspace PRs 640 (`01cca15d`) and 632 merged.
- Memory: the 564-615 MB figures trace to w647:12, w656:10, w668:18; today's memory is correctly NOT MEASURED (row Q-019 stays blocked on a host-role session).
- No financial commitment: the larger host is marked a new recurring cost, founder-only (class E), ESTIMATE, not applied. No criterion marked MET. The only workflow dispatch is the allow-listed read-only probe.

Nit (non-blocking): "tens of MB" for the writable layer (lines 11 and 71) sits in a row labelled MEASURED + CODE-READ; it is an ESTIMATE.

Verdict: APPROVE at this exact head. Not merged by cursor.
