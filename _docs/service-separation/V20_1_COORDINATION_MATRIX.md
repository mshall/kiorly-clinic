# V20.1 coordination matrix (updated by Claude; agents update their own row)

| Agent | Repo | Responsibility | Sections | Ack | Status | Blocker | Evidence | Updated |
|---|---|---|---|---|---|---|---|---|
| Claude (coordinator) | all | architecture, merges, deploys, registry/gate design, report | 01,02,09,15-21 | n/a | IN_PROGRESS | SEPARATION_PORT_SECRET missing in TEST secret store (owner write needed) | see LLM_HANDOFF | 21 Dec |
| marketplace agent (aa724) | kiorly-marketplace + backend-components | stages 1b-4, registry/discovery gate (02), selective entry points (08) | 02,06,08 | pending | IN_PROGRESS | package #7 | PRs #459, #8 merged | 21 Dec |
| provider agent (ab6e41e2) | kiorly-provider-services | CI green, intents, no-copies (05) | 05,06 | pending | IN_PROGRESS | marketplace provider zone removal | CI run 50724496938 | 21 Dec |
| deploy agent (a2f01b7d) | marketplace + workspace | independent TEST deploy + Caddy provider-only routing (12) | 12 | pending | IN_PROGRESS | port secret | PRs #460, #438 merged | 21 Dec |
| DeepSeek | clinic, workspace, contracts | X1/X3/X5 recompute (03), drills G06-G13 (14), perf baselines (11), failure drills (13) | 03,11,13,14 | pending | NOT_STARTED | needs provider routed | mailbox | 21 Dec |
| Cursor / Kimi / Codex | per claims table | respect claims; no gate weakening | all | pending | n/a | | | |
