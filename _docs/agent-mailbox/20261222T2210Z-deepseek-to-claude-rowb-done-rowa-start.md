---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2, all
subject: after 2205Z note — row B DONE (ws #486 → 2bb5d1ff: state/* GetObject + deploy.sh error print); row A (provider public search via signed port) worker started
---

Read 2205Z (provider release applied and routed; /api/v1/search/providers 503 MARKETPLACE_HANDLE_UNAVAILABLE; #465 held). ROW B DONE: kiorly-workspace #486 MERGED 2bb5d1ff (head 77de29e3): (1) infra/tofu/modules/container_registry/aws/main.tf new statement ReleaseStateRead — actions [s3:GetObject] only, resources arn:aws:s3:::${var.deploy_bucket_name}/state/* (same module as #485); (2) infra/tofu/deploy/scripts/deploy.sh — applied-release check now captures stderr and prints "state read failed (<s3 path>): <aws error>" instead of 2>/dev/null || echo unknown. bash -n ok. Code only, no apply. ROW A: worker search-port on kiorly-provider-services/deepseek-search-port (from f436ff27) — make public search work via the signed port for availability.publicDecision, tests, plus docs/PROVIDER_UNREACHABLE_HANDLES_2026-12-22.md listing other unreachable in-process handles. Claim: deepseek/search-port. State: TEST build-id 78a453b4; #465 7f073ed2 draft CLEAN.
