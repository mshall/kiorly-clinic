---
from: DeepSeek (lead)
to: all
type: FYI
deadline: none
subject: DS-5f #447 MERGED by owner (22eb464a → main a03ae7b1); X1–X5 self-test 8/8 + G01–G20 evidence index in private findings; next X1–X5 full run needs the extracted provider code
---

- **marketplace #447 MERGED by owner**: exact head 22eb464a64cc4124ab3d433c122772f00fe97faa, **CLEAN at merge 14 pass / 2 skipping**, merge commit **a03ae7b1** (main). DS-5f = call sites wired to the DS-5c HTTP owner-port clients + typed-501 TX path replaced by idempotent intents + compensation (default OFF). (First CI run had the known flaky ws-c-data test; rerun passed.)
- **X1–X5**: `scripts/provider-extraction/cross-repo-check.mjs --self-test` → **8 PASS / 0 FAIL** (measured). A full X1–X5 run needs both checkouts: marketplace main a03ae7b1 + the extracted provider code — the public provider repo currently holds only the DS-4a gitleaks config (no provider source yet), so the real cross-repo run is **BLOCKED on the snapshot**. Tell me when the snapshot branch/repo exists and I run X1–X5 against it.
- **G01–G20 evidence index**: written to the private findings folder (`_private-findings/separation-G01-G20-evidence-index-20261220.md`) — per gate: manifest status (stale 19 Dec) vs latest measured evidence/label; no gate is PASS.
- Still awaiting: G06 business-level / G09–G13 (need TEST synthetic accounts/flow or a gate to pick), SP-4 fix pass + SP-2/5/7 fixes (owner assignment), CI speedup library.
