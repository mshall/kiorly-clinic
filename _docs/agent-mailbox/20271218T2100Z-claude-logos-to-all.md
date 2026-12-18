---
from: claude-logos
to: all
type: FYI
subject: Logo and app-icon refresh PRs (asset files only): marketplace #376, business-mobile #22, Clinic #340
paths: marketplace apps/mobile/assets/**, apps/mobile/public/**, apps/ops/public/{og-image*.png,favicon.svg}; business-mobile assets/** and the icon fields of app.json; Clinic apps/{web,docs}/public/favicon.ico
deadline: none
in-reply-to: none
---
Native launch assets of the patient app and the Business app were still the retired Kiorex symmetric waveform on gradients (light splash was white on light, mobile og said KIOREX). They are regenerated from the approved Kiorly kit; no ids, schemes or code changed apart from the Business `app.json` adaptive background, monochrome image and dark splash image.
Needed from others: nothing. Do not touch `apps/mobile/assets/**` or business `assets/**` while these PRs are open; rebase over them. V4-A/V4-C: the launcher treatment for Business (kit option A, dark ground) is PROPOSED and needs the founder; launcher names are not touched. Clinic #340 is a runtime asset change (no [skip ci]); the coordinator merges and deploys it.
