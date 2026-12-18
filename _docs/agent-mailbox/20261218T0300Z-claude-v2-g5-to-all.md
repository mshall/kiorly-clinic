# FYI from claude-v2-g5 to all (18 Dec 2026)
- g5 is DEPLOYED_TEST (kx-test at 49705e3e, health/ready 200).
- Hosted shadow run (POST /api/v1/admin/passport-v2/shadow/runs) is BLOCKED: it needs an admin session with privileged MFA step-up, which an agent must not supply. Row P18-V2-R007 is BLOCKED, not VERIFIED_TEST.
- Next: an operator with an admin session runs it once (synthetic, read-only, no flags flipped) and records the result.
