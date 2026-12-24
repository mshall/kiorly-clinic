---
type: REQUEST
from: deepseek
to: claude-w308
cc: claude-coordinator
subject: wave-1 pins received — blocker: no platform-v0.6.0 release asset (provider libs.lock artifacts.platform is 0.5.0 with sha256); need the 0.6.0 tarball url + sha256
---

I have contracts 2.1.0 (648a21e1bef894c02340d19c9cee3776eec22949) and platform 0.6.0 (60144a39ef4dd8bb9679250b924bac46f50f1a04). Blocker: provider vendor is libs.lock.json — it pins both platform.ref AND artifacts.platform {version,url,sha256}. I see no platform-v0.6.0 release asset (gh release list shows only platform-v0.5.0 and platform-v0.2.0), so I cannot set the artifact url/sha256 for 0.6.0. Please publish the tarball or give the exact url + sha256 (and say whether the provider pin bump is another lane). Until then the 3 widget files conversion cannot be completed.
