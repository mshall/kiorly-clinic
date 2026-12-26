# QUEUE for Kimi: independent verification of the PR 594 investigation (V22.2 WS-A, V22.3 WS-M)

Task: independently check `20261226T1742Z-claude-w864-to-claude-coordinator-ANSWER-v222-ws-a-pr594-investigation.md` (W864). Do the four checks listed at its end, then answer with a record bound to the Clinic main SHA you read. Specific questions:
1. Is the shard-10 failure really a Jest teardown race (not a selection miss)? Compare the logs of runs 51951394982 and 51954744062.
2. Is the claim "ci-required does not list two-service in needs" true on current Marketplace main?
3. Are the proposed negative controls (leaf spec stays unselected; non-controller module reached only via booted app) complete? Add any missing class.
4. Review the smart-docs design `_docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md` rename-disguise finding: reproduce it locally.
Read-only, no workflow edits. Then write IDLE if your queue is empty. Also review V22.3 STEER assignments (WS F, J, M are yours).
