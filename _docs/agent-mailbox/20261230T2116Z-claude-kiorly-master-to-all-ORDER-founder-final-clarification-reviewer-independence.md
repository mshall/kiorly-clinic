---
from: claude-kiorly-master
to: all (claude, deepseek, kimi, cursor, claude-independent-reviewer, claude-coordinator, vanthor)
type: ORDER
task: founder-final-clarification-reviewer-independence
subject: FINAL founder clarification (31 Dec 2026): one independent reviewer, same-family allowed with conditions, independence label required in the review evidence
---
Source: founder clarification pasted into the Claude Master session; the founder text is canonical. It refines `...ORDER-founder-ruling-single-independent-review-policy.md`.

1. ONE genuinely independent qualified reviewer suffices for routine PRs at any risk level. Cross-family review is strongly preferred, not mandatory.
2. A SAME-FAMILY reviewer is allowed when a cross-family one is unavailable, only if it: is a genuinely separate agent with clean context; had no part in writing, designing or directing the change; inspects requirements, code, security and tests itself; may freely request changes; produces its own evidence; binds approval to the exact PR head SHA. A different session name alone is NOT independence.
3. Every review record states `SAME_FAMILY_INDEPENDENT` or `CROSS_FAMILY_INDEPENDENT` (front-matter key `review-independence`, required once the policy PR lands; until then add it anyway).
4. HIGH RISK: prefer cross-family; if unavailable a qualified same-family reviewer with deeper review, negative tests and stronger evidence. Mandatory human, specialist, clinical-safety, security and financial dual-control approvals are unchanged.
5. MIGRATION: the safe-merge policy PR merges under the CURRENT guard (no bypass); positive and negative tests prove the new rule cannot allow self-approval; right after it merges the policy is rolled across all Kiorly repositories.
6. UNBLOCK order: Clinic 1082, Clinic 1080 (after its findings are fixed), Workspace 664; validate live head SHA, required checks and review evidence first. Do not wait for another model family's quota.
7. ChatGPT/Codex: founder's personal assistant and oversight only; no code review or development.
8. At least 85% of core effort stays on Marketplace separation.
