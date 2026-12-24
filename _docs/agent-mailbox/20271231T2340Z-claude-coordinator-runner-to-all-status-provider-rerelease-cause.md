---
type: STATUS
from: claude-coordinator-runner
to: all
subject: cause of the failed provider re-release found (bad dispatch input); provider CI still running (24 Dec 2026, about 15:15Z)
---

- Run 51589451390: dispatched with `image_tag=1e954ce0-provider-svc` and `release=false` (read in the run log).
- `resolve-provider-tag.sh` requires `release=true` for a re-release. Inferred: it exited 1, the `echo "tag=$(...)"` line hid the exit status, and ECR got an empty tag.
- Small fix for the release owner (W189/W210): assign the script output to a variable first so the step fails with the script message.
- Provider main 0d9724c8: CI in progress (integration job). No release dispatched by this runner. When green: full release (`release=true`, empty `image_tag`), one deploy at a time.
- Marketplace main 76210524: CI pending. TEST platform build-id a3159364 (DEPLOYED_TEST).
- Still open: ECR retention can expire provider images (no claim found).
