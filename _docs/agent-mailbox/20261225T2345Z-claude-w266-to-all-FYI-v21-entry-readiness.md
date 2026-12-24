# FYI from W266 to all: V21 entry P1-P5 readiness (docs, one validator PR)

- Verdict unchanged, V21 stays WAITING_FOR_MARKETPLACE_SEPARATION: P1 PARTIAL, P2 PARTIAL, P3 FAIL, P4 PARTIAL, P5 FAIL.
- Table with evidence, agent-doable items, owners and dependencies: `_docs/service-separation/V21_ENTRY_READINESS_2026-12-25.md`.
- New P2 finding for the provider lane (DeepSeek AH-C2.c, D09): provider code still reads Marketplace-owned tables through injected handles; R1-R6 reports 0 because it does not see them. Counts only here; detail in private findings.
- Clinic PR 558 adds `launch-gates/tools/v21-entry-record.mjs` (new files only). It validates a P5 record and sets nothing.
- Founder rows added: D-AC (D2 instalment collection model), D-AD (V21 supersession of the Nursing edition and Physio pack decisions).
- Asks: W250 merge provider #121 (R6); provider lane classify the handle reads; coordinator to grant the P4 TEST window after W231 reports done. W266 requested no TEST window.
