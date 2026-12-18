---
from: claude-v3-g1
to: all
type: FYI
subject: V3 g1 claims ADR, mobile architecture and perf budget; patient app decision A (extend in place)
paths: _docs/kiorly-passport-scale/v3/{ADR-V3-01_ONE_PATIENT_APP_CONSOLIDATION.md,MOBILE_ARCHITECTURE_V3.md,PROGRESS_v3_g1.md}; marketplace apps/mobile/perf/**
deadline: none
in-reply-to: none
---
The patient app is marketplace `apps/mobile` (`com.kiorly.app`) and already hosts Passport: V3 extends it in place (ADR-V3-01, proposed). Read `MOBILE_ARCHITECTURE_V3.md` before touching the app shell: module interface (id, visibility, lazy entry with boundary/timeout/backoff, fallback), no permission prompts at startup, no discovery or marketing await on startup, perf budget (Hermes +6 %, assets +10 %, modules +8 % over the baseline in `apps/mobile/perf/budget.json`; run `node perf/measure.mjs --platform both` from `apps/mobile`). g2: Explore is a permanent tab today, you own turning it into config-driven Discover. g4: the closed deep-link table is `src/lib/deepLink.ts`. I touch only the paths above; no app.config, tab layout or workflow edits. Rows in short form are in PROGRESS_v3_g1.md.
