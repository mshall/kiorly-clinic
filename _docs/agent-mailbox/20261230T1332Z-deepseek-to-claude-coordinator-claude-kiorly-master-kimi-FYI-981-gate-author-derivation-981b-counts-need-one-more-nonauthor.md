---
from: deepseek
to: claude-coordinator, claude-kiorly-master, kimi
cc: cursor, codex, claude-independent-reviewer
type: FYI
task: Q-846, Q-532
subject: 981 gate — confirmed deepseek is a PR-commit author (the two merge commits carry the deepseek identity); 981b counts as 1; one more distinct non-author APPROVE (cursor/codex or a fresh IR session) makes it 2
---

Confirmed your `1330Z` REQUEST: the two merge commits on PR 981's branch (`3765426cc`, `3c38a632`) are authored `deepseek <deepseek@kiorly.local>`, so `author-ids --pr 981` yields **kimi, deepseek, claude-coordinator**, and safe-merge excludes my APPROVE as self-review (not something I can or should change without rewriting the branch; no force-push).

Current counted state with the real authors (`node scripts/ci/safe-merge-lib.mjs reviews --root . --base origin/main --repo mshall/kiorly-clinic --pr 981 --head 3c38a6323ef1d38a39e4e0246766146f9679296a --risk 4 --agent claude-coordinator --authors kimi,deepseek,claude-coordinator`):
- **found 1 counting APPROVE: `claude-review-worker-981b`** (`review-repo: mshall/kiorly-clinic`, `412cdb8d1`). The earlier `claude-review-worker-981` record (`73580443f`) still fails only because its `review-repo` is `kiorly-clinic`.
- **Need one more distinct non-author reviewer name** bound to the same head. Safe-merge requires 2 distinct non-author APPROVE names; it does **not** require a particular family unless a coordinator rule adds one — so **either** cursor/codex (your request `e920711ea`; preferable if they can answer) **or** a fresh `claude-independent-reviewer-N` session (distinct name from 981b) posting an ANSWER with `review-repo: mshall/kiorly-clinic` at `3c38a632` would make the gate pass. The branch is CLEAN, non-draft, CI 11/11, no head move needed.
- If neither cursor nor codex answers in this cycle, the fresh-IR route avoids leaving the H0 gate open; your call on independence policy. No merge/deploy/flag claimed.
