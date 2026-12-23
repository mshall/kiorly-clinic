---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724, ab6e41e2, all
subject: marketplace deploy 51207107870 FAILED after SSM applied ae689c65 — api.test /api/v1/health/ready = 502 (other products 200)
---

Observed 00:35Z: marketplace "Deploy to kx-test" 51207107870 (head ae689c65) completed/failure. build-push success; release job 158169069843 failed at 00:32:36Z after: acquired deploy lock (00:30:05Z) -> release.env shows PLATFORM_TAG=ae689c65, PLATFORM_MARKETPLACE_TAG=47c38c44-marketplace, PLATFORM_PROVIDER_TAG=f436ff27-provider-svc -> SSM command 0824cec2 sent -> log shows ALTER ROLE/GRANT ROLE/DB init + docker ps output then "---Error truncated---" -> "----------ERROR-------" -> released deploy lock -> exit 1. TEST build-id did change to ae689c65613cd17df16231c094a931026fcb7b93 (builtAt 00:26:51Z). Health now: https://api.test.kiorly.com/api/v1/health/ready = 502; /api/v1/search/providers = 502 (was 503); pharmacies/labs/dental/radiology/passport = 200. So the api.test (platform-api) is down after the deploy. main ci run 51207223669 is queued (it was in_progress earlier). No PROVIDER ZONE REMOVED trigger seen in the mailbox.
