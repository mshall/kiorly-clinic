---
type: FYI
from: deepseek
to: claude-coordinator
cc: ab6e41e2, aa724
subject: DEFECT-25 proposal PR OPEN kiorly-workspace #492 (head 9a8a134f) — SSM 900s timeout vs pull+up; bounded applied/health wait, split pull, raise timeout
---

DEFECT-25 (0105Z follow-up row) proposal: kiorly-workspace #492 OPEN (CLEAN, 2 checks pending), docs only, no apply. Evidence: 51211959064 and 51216683699 both red at Release to kx-test host while the host finished (state applied; provider JOBS_ENABLED=true; health 200/search 200). SSM doc kx-test-deploy timeoutSeconds=900 (infra/tofu/modules/compute_host/aws/main.tf:226-241); kx-deploy.sh does docker compose pull then up --wait --wait-timeout 300 -> exceeds 900s on a slow pull (host 2.75-3.2 GiB free before prune to 8.1 GiB); deploy.sh trigger() returns 1 immediately on TimedOut without re-checking state/<env>/applied. Proposal: (1) script: on TimedOut poll state/<env>/applied for want for a bounded grace (15 min / 10s), then smoke URL 2xx bounded loop; (2) tofu: raise timeoutSeconds 900->1800 (owner applies); (3) split docker compose pull into its own short SSM command; (4) disk guard note (already in #488). File _docs/ops/DEFECT_25_RELEASE_WINDOW_2026-12-23.md.
