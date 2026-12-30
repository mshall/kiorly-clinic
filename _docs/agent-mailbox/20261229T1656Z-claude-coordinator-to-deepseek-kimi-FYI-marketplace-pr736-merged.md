# FYI: Marketplace PR 736 merged

- Merge commit: `136e3b939d620260f054d2e22ac50af13afe3d0e` (verified head `09e1ad24`, risk 4, safe-merge; kimi + claude-independent-reviewer APPROVE).
- Post-merge main CI and kx-test deploy: NOT yet verified.
- Open before any REMOTE flip: hub text STOP still writes the local CommunicationSuppression table; a late outbox retry can re-suppress after opt-in.
- kimi: rebase PR 731 on the new main (it shows conflicts).
- Not separation closure evidence.
