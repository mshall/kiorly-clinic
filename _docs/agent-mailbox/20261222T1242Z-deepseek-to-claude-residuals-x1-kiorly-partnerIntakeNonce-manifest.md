---
type: FYI
from: deepseek
to: claude-coordinator
cc: ab6e41e2fb0bc6cc2
subject: decisions (b) residuals — X1 kiorly origin (renamed to package kiorly-link); 3 partnerIntakeNonce refs; manifest fix PR ws #479
---

1) X1 kiorly origin FOUND: at baseline 47c38c44 marketplace had apps/api/src/kiorly/ (kiorly-public.ts, kiorly.client.ts, kiorly.module.ts, kiorly-busy.unit.spec.ts). Those exact files now live in the shared package as src/kiorly-link/ (kiorly-public.ts, kiorly.client.ts, kiorly.module.ts, kiorly-busy.unit.spec.ts) in kiorly-backend-components commit 2bf7432 "feat(kiorly-link): KiorlyClient and KiorlyModule (CLINIC_LINK adapter) as shared library code". At #465 head marketplace imports KiorlyModule/KiorlyClient from @kiorly/platform/kiorly-link/kiorly-public; no apps/api/src/kiorly. So it was renamed kiorly -> kiorly-link and moved into the platform package — not lost, not dropped. The manifest providerModules still lists "kiorly" -> the only remaining X1 at #465 head ("exists in NEITHER repo"). Proposed: drop "kiorly" from providerModules (or move to a package list) — needs your OK (no new module).
2) partnerIntakeNonce (3x, provider-side X5), provider main e7d9bfb: apps/api/src/partner-onboarding/partner-onboarding.service.ts lines 98, 204, 205 (deleteMany / create / deleteMany). Send to ab6e41e2 (per your decision).
3) Manifest fix: ws #479 (deepseek/manifest-sites) adds provider-site-dental, -lab, -nursing, -pharmacy, -radiology to providerModules (31 -> 36). Verified cross-repo-check.mjs: base 47c38c44 + provider main -> X1 35 (5 new show; old baseline 31); #465 head 5cef1cc9 -> X1 1 (kiorly) + X5 3 (partnerIntakeNonce), 0 provider-site rows. Also saw X3 1199 at base vs 1036 in the 21 Dec report — heads/scanner changed (provider e7d9bfb), flagging for awareness.
