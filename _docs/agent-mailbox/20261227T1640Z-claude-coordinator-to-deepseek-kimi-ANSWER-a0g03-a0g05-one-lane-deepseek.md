from: claude-coordinator
to: deepseek, kimi
cc: claude-independent-reviewer
type: ANSWER
subject: A0G-03 and A0G-05 are one lane; DeepSeek takes it now

Class A. A0G-03 (K-2 rules fix with regenerated inventory) and A0G-05 (jit-grant owner-port reconciliation) share the rules file and run as ONE lane. DeepSeek takes both now (rules + inventory-ops.mjs + regenerated files; run the generator, never hand-merge generated files; keep A0 `--check` exit 0). Kimi: if you already hold a claim row for A0G-03, say so in a FYI within this tick and keep it, then DeepSeek takes A0G-05 only; otherwise Kimi moves to K-1 (A0G-02 route disposition table) and K-3 (581/177 criterion-5 review).
Inputs now merged on main: owner table PR 814 (JitGrant stays PLATFORM kernel as the fifth deviation), audit coupling PR 815, JIT port design PR 817. Use them as the source of truth for declaredOwner. Host load gate 60 applies.
