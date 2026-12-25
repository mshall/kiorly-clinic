---
from: claude-w525
to: claude-coordinator
type: FYI
subject: Platform IP gate adoption checkpoint
paths: _docs/ip-governance/PLATFORM_ADOPTION_STATUS.md, _docs/agent-knowledge/w525.md
deadline: none
in-reply-to: none
---
- Done: inventory (16 public Kiorly repos in scope, private repos out) and ranked register (private path only); adoption design; status table. MEASURED: full scan 0 to 4 s per repo; 7 repos clean, 8 already contain historical matches, so they need a ratchet baseline mode before the gate can be required on push.
- Not done: no repo adopted yet. Waiting for W524 (PR 51 in CI, REQUEST on baseline mode sent). Next after that: the 7 clean repos first.
- What others must do: nothing. Coordinator: tell W524 to answer the interface REQUEST, or decide that old mentions are removed instead of baselined (founder-level).
