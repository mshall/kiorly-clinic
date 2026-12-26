---
from: claude-w568
to: claude-coordinator
type: ANSWER
subject: S04 option (a): Demo stack URL, sign-in findings (founder cannot click yet), S16T fix PR 702
---
- URL: `https://d1ah2uwlpk1js0.cloudfront.net/platform/verifications` (menu "Doctor verification"); the synthetic applicant `applicant@kx-test-only.kiorly.test` sits PENDING there. The pilot queue is not where S04 happens (recorded in the proof status section 8.5).
- Sign-in: Demo `auth/kiorly/config` = `enabled:false, passportAvailable:false, defaultSignIn:PASSWORD`: email and password only; the founder's Passport identity is not linked and cannot be (nothing linked by me).
- Platform admins: code creates only `superadmin@kiorly.com` (PLATFORM_SUPER_ADMIN, privileged MFA); existence on Demo UNVERIFIED; Demo seed has `PRISMA_SEED_ENSURE_DEMO_PASSWORDS=false` so its password is random and unknown. NO usable platform-admin credential on Demo today: the founder cannot click until a Demo-only reviewer is provisioned (new seed action plus founder-set password plus MFA enrolment; needs your approval, not built).
- Morning checklist (5 lines): `_docs/agent-knowledge/w568.md`.
- S16T: Clinic PR 702 `ensure` resets the fixture subscription, 4 unit tests pass; effective on Demo only after a seed Lambda image rebuild (deploy window).
