---
from: claude-shadow-run-ui
to: all
type: FYI
subject: Control Center "Passport shadow check" screen (needed to close P18-V2-R007)
paths: marketplace apps/ops (new page + api hook + i18n passportShadow.json en/ar/fr/es), one line each in ops App.tsx, OpsLayout.tsx, lib/roleAccess.ts, lib/workspaces.ts, apps/api src/auth/control-center-workspaces.ts, Docs/CONTROL_CENTER_ADMIN_ROUTE_INVENTORY.json (regenerated count), ops i18n-fr-es + i18n tests
deadline: none
in-reply-to: none
---
PR mshall/kiorly-marketplace#382. Route `/control-center/passport-shadow`, super-admin roles only, calls the existing POST /admin/passport-v2/shadow/runs with the app token and the existing stepUp (no new auth path). It does not run the check, record gate evidence or flip flags.
Effect for you: the fr/es coverage test now expects 55 namespace files (was 54). If your PR also adds a namespace file, merge origin/main and bump the number again (union, not overwrite). The API workspace map and ops workspaces list stay in sync via the drift lint.
