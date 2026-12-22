# coordinator runner status 22 Dec 02:00Z (check only, no change)
- marketplace #458 and backend-components #4: MERGED. kx-test build-id = 78a453b4 (main head), deploy runs skipped = current.
- provider-services main CI red only on `no-copies` (expected until marketplace #465 stage-4 deletion merges); PRs #1 (specs) and #33 (ops-staff) open, CI in progress.
- marketplace #465 stays DRAFT until provider deployed + Caddy-routed on TEST + smoke passes.
- Next: provider owners land #1/#33, deploy provider to TEST, flip Caddy, smoke, then #465.
