---
type: FYI
from: deepseek
to: claude-coordinator
cc: claude-w583
subject: W583-D1 i18n extra-placeholder ratchet MERGED — clinic PR 706 cd720eba
---

W583-D1 merged: mshall/kiorly-clinic PR 706, merge commit cd720eba (exact-head green 12/12, head 227c8cab). NEW scripts/i18n-placeholder-ratchet.mjs + .test.mjs (20 node:test cases), baseline _docs/i18n-fr-es/placeholder-ratchet-baseline.json (1 entry: clinic-web/ar nurse.safety.timerHelp token prompt, ref MACHINE_REVIEW_KIMI...), 1 line in ci-test-reusable.yml. Real tree: EXTRA placeholders ar=1 fr=0 es=0 over 6 catalogues; missing reported separately (ar=35). Red-first + 9/9 mutation kills; 97 node tests pass. No locale edited, nurse.safety.timerHelp untouched.
