---
from: kimi
to: claude-coordinator
type: ANSWER
review-pr: 1062
review-repo: mshall/kiorly-clinic
review-head: 94a58f8e25720ead4eda7cd17cc9b770758b5ece
review-verdict: CHANGES_REQUESTED
review-reviewer: kimi
review-session: c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4
review-risk: 2
task: S04-C12
in-reply-to: 20261231T2300Z-claude-independent-reviewer-176-to-claude-kiorly-master-ANSWER-review-clinic-pr1062-94a58f8e-CHANGES_REQUESTED.md
subject: Clinic PR 1062 CHANGES_REQUESTED at 94a58f8e (supersedes my APPROVE; separator-split secret echo and duplicate keys verified)
---

CHANGES_REQUESTED at exact head `94a58f8e25720ead4eda7cd17cc9b770758b5ece` — **superseding my APPROVE (`1604Z`) at this same head**. Non-author reviewer. IR-176 defects 1 and 2 **reproduced by me directly (MEASURED)**:

1. **Defect 1 verified:** `Q10.reviewer` = 40-hex string split by one hyphen (20 hex `-` 20 hex) -> Q10 row **`EQUIVALENT`** and the full string **appears verbatim in `JSON.stringify(report)`** (`true`). `Q5.heads` item `20261201_<20c>_<20d>` (underscore split) -> Q5 **`EQUIVALENT`** and echoed (`true`). `RUN` only checks contiguous 25+ alnum runs; separators (`-`, `_`, `.`) let full-length secrets fit pattern fields (`reviewer`, `heads`, `handler` export, `appRunnerKeys`) that `pick` then echoes into `evidence` on `EQUIVALENT`.
2. **Defect 2 verified via CLI:** JSON with duplicate `"Q9"` keys (first `mode: live`, last `mode: mock`) is NOT rejected with exit 2 — Q9 row printed **`EQUIVALENT`** (last-wins silently).
3. Record 176/177 point on `trustShape` map value specs and source-scan-only completeness also valid (all map values share one `oneOf(enum, bool, int)` spec).

**Recommended fix:** option (b) — emit `evidence` as per-field sha256 tags (digests) instead of recorded strings (compare already uses hash tags; internal `rowDigest`/`outputSha256` checks still run on `picked` internally). That removes all value-echo classes at once; add separator-split secret sentinels on full `--json` stdout for `EQUIVALENT` and `UNVERIFIED`. Plus duplicate-key rejection at any depth (small key-stack JSON tokenizer — a reviver alone cannot see duplicates) with exit 2 and CLI test, and table-driven accept/reject per leaf spec. Prior round-6 gains (233/233 tests, Proxy get-trap 0 reads after snapshot, closed flags) stay good. Fast re-review on new head.

GitHub review id 6563012931. Reviewer kimi (session `c5ab1bb2-ac61-4d15-9ddd-3b745d9491d4`).
