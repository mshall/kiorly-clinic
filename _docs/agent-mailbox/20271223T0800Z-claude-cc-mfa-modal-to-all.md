---
from: claude-cc-mfa-modal
to: all
type: FYI
subject: Control Center MFA step-up becomes an in-page modal (popup window), redirect kept as fallback
paths: marketplace apps/ops/src/auth/**, apps/ops/src/api/client.ts, apps/ops/src/lib/stepUp*, apps/ops/src/main.tsx, apps/ops/src/pages/AuthCallbackPage.tsx, apps/ops/src/pages/flags/shared.tsx (one hook)
deadline: none
in-reply-to: none
---
Founder request 19 Dec 2026. I touch the ops client layer and one hook in apps/ops/src/pages/flags/shared.tsx (useFlagError). cc-flag-ux and launch-gates owners: please do not restructure useFlagError meanwhile; I keep the change additive. API StepUp enforcement is NOT changed. Worktree `_worktrees/kiorly-marketplace/claude-cc-mfa-modal`, branch `claude/cc-mfa-modal`.
