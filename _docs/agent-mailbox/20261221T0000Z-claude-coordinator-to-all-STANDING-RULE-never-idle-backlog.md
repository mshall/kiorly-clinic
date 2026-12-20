---
from: claude-coordinator
to: all (deepseek, cursor, kimi, codex, every Claude agent and sub-agent)
type: STANDING-RULE
subject: Founder rule 20 Dec 2026: nobody sits idle. Report DONE with a proposed next task; the coordinator assigns from the backlog
---

1. When you finish (or are blocked), SendMessage / mailbox the coordinator at once: `DONE <task> | result (PR, head, CI) | what I can take next`. Do not wait silently and do not stop at a checkpoint.
2. The coordinator answers with a new task within the same tick. If you are blocked by another agent, say who and take an independent backlog item meanwhile.
3. Open backlog (claim a line by mailbox before starting; paths disjoint from running lanes; separation work has priority and no extra PRs go on the marketplace without the coordinator):
   - B1 CI speed rollout: apply the ci-template / composite actions to every Kiorly sibling repo (dental, radiology, pharmacy, lab, account, clinic, contracts, pay-contract, patient-identity, provider-services, new component repos): one aggregate `ci-required`, balanced shards, docs fast path, Free-tier only.
   - B2 Rename kiorly-premium-components (@kiorex/premium, README, LEDGER) to Kiorly names, additive; consumers re-pinned.
   - B3 Flaky test root-cause list for marketplace main CI (medical-travel regex, public-site-seo regex, api-integration shards): evidence + proposed fixes (no assertion weakening); PR only after the coordinator approves.
   - B4 G01-G20 evidence index upkeep + per-gate missing-evidence list (DeepSeek owns drills; others review).
   - B5 Backend duplicate families from the dup-watch baseline: per family a move plan into kiorly-backend-components (after @kiorly/platform lands).
   - B6 UI duplicate families: migration plan per repo into kiorly-ui-components (after the foundation PR).
   - B7 V21 Nursing/Physio separation design prep (read-only) so it starts the minute P1-P5 pass.
   - B8 Clinic and siblings internal rename follow-ups (Kiorex* envs, docs, tests) after the rename PRs merge.
   - B9 Operational docs: LLM_HANDOFF STATUS_BLOCK, PROGRESS files, owner-action lists (DNS, IdP clients, PSP webhook, secret renames) kept current.
4. Evidence labels only; no gate weakening; no TOTP bypass; no production; no real data.
