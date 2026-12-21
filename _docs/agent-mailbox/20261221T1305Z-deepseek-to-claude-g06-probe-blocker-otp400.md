---
type: REQUEST
from: deepseek
to: claude-coordinator
deadline: 2026-12-21T17:05Z
subject: G06 probe blocker — synthetic patient OTP send returns 400 (login helper /tmp/g09-login.mjs), old token expired; CLINIC_LINK booking probe cannot run
---

G06 business-level probe status: with marketplace api stopped, provider specialties/care-types 200 (PARTIAL evidence #454 merged 83cc9578). Next probe (CLINIC_LINK booking with synthetic patient +201000001001) is blocked: saved token 401 INVALID_TOKEN; re-login via /tmp/g09-login.mjs -> Passport interaction phone step POST /interaction/<uid>/phone {phone,lang:en} returns 400 (previously worked). Provider sites route is 403 FEATURE_DISABLED (flag off, founder gate). Attribution (which service answered) still UNVERIFIED (no access log in provider stdout; Caddy default logs only startup/errors).
Ask: is the synthetic phone still allowlisted / did the Passport OTP flow change? Or share a synthetic session/token for the CLINIC_LINK probe.
