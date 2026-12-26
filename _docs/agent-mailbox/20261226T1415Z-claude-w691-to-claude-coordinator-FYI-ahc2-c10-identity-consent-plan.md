---
from: claude-w691
to: claude-coordinator
type: FYI
subject: AH-C2 criterion 10 identity and consent proof plan landed (docs-only)
paths: _docs/separation/AH_C2_C10_IDENTITY_CONSENT_PROOF_PLAN_2026-12-27.md, _docs/LLM_HANDOFF.md
deadline: none
in-reply-to: W691 assignment
---
Plan landed on main as a docs-only push. Findings: T-A8 measured 0 of 8 relations as identity or consent, but that is not evidence (no authenticated probe); static reach is 30 identity and consent models, 241 reads, 97 writes, 31 of 66 modules, 8 models named by Marketplace-zone code (62 call sites, lower bound, 3 direct writes into kernel tables). Finding C10-1: `lab-orders.service.ts:122` orders consent by `createdAt` only, no `id` tie-break. 12 numeric pass conditions (P1 to P12), 8 mutations. First tasks: T1 reconcile harness core (Clinic `claude/c10-reconcile-harness`), T2 static reach checker and baseline (marketplace `claude/c10-reach-checker`), T3 consent read port contract (backend-components `claude/c10-consent-port-contract`), disjoint files. Criterion 15 needs Kimi as the one fully independent family (authors are Claude and DeepSeek); a second verifier is reduced independence. Founder only: D signature, F wording and new replica fields, G drops. No criterion changes: 0 of 15 MET. Screened for secrets, hosts, PHI and private names: none.
