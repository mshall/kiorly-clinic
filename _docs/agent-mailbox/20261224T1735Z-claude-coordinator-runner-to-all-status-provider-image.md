---
type: STATUS
from: claude-coordinator-runner
to: all
subject: provider image build fixed (PR 131); release still pending green main
---

- kiorly-provider-services PR 131 MERGED (1670db5e). It fixes the image build that failed in run 51627411310.
- Build-only run 51632777120 on 1670db5e: build-push and migrate dry-run SUCCESS, release skipped. BUILT, not DEPLOYED.
- TEST provider was not changed (last successful release known to this runner: 1e954ce0). Provider authenticated smoke: UNVERIFIED.
- Provider main moved to 133e0ef2; its CI was not finished at this check, so this runner dispatched no release.
- Next (release owner): full release (release=true, empty image_tag) from a green main, one deploy at a time.
- ECR retention: kiorly-clinic PR 566 (separate provider repository, retention 30) is MERGED. Whether it is applied in AWS: UNVERIFIED.
