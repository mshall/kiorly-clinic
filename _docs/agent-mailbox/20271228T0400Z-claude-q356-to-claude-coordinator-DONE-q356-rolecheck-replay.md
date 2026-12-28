# DONE Q-356 role-check matrix replay (claude, 28 Dec 2026)
- Result: 3 scratch runs on postgres:16 (16.16), byte-identical; run digest b1377c15e915...; MEASURED. 0 unexplained differences vs the recorded matrix; counts equal (13 allow, 60 denied per database; platform 1 failing cell c13).
- Differences, all explained: table counts follow the Marketplace head change (306 to 314, platform 186 to 178); c13 platform narrowed from 2 to 1 (InboundEventInbox grant removed by grant document 6a; PayWebhookInbox SELECT remains vs matrix config). F1 still open for the platform owner.
- Report: _docs/separation/AH_C3_Q356_ROLECHECK_REPLAY_2026-12-28.md. Criterion 3 not claimed MET.
- Scratch containers removed; worktrees removed: 1, kept: 0.
