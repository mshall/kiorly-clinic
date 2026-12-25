# Kiorly Universal Experience Framework (KUXF)

Canonical index. Founder directive P0, 24 Dec 2026: a platform-wide set of independently versioned, selectively adopted shared capabilities (not a monolith, no mandatory service, no Marketplace dependency). Discovery lead: KUXF-01 (W353). Status (26 Dec 2026): 16 shared packages merged as libraries (FIXTURE_TESTED, no device evidence, nothing deployed or enabled), 16 kill switches registered in contracts; the rest is discovery. Current numbers: `EXECUTION_TRACKER.md`.

| File | Content |
|---|---|
| `CAPABILITY_REGISTRY.md` | what exists today, per capability, classified from source; duplicates; policy reviews |
| `APPLICABILITY_MATRIX.md` | capability x product, product platforms, capability x platform, explicit not-applicable reasons |
| `OWNERSHIP_AND_FILE_MAP.md` | canonical homes, package ownership, ordered file-ownership map, hotspot queue |
| `PLATFORM_FACTS.md` | official-documentation facts, UNVERIFIED list, licensing and cost record |
| `WAVE_PLAN.md` | proposed waves, agent allocation KUXF-02..20, offline classes A-E, first increments |
| `REUSE_FIRST_INDEX.md` | what to reuse first: need, CAP id, package, kill switch, owner (check before writing any new helper) |
| `EXECUTION_TRACKER.md` | founder statuses per capability and per increment, no percentages |
| `discovery/` | per-capability discovery notes for CAP-21 to 23 and CAP-25 to 28 (W449): existing code, official platform facts, proposed API, kill switch, privacy, tests, risks, size |

Related, not duplicated: Document Capture (W352, `_docs/document-capture/`), `_docs/governance/KIORLY_GLOBAL_EXPERIENCE_STANDARD.md`, `_docs/governance/CREATIVE_TOOLING_SELECTION.md`.

Hard rules (summary, the directive is authoritative): no biometric templates or local-only auth; offline classes A-E; print retries never repeat a transaction; no sensitive data in links, widgets, lock screens, wallet passes, telemetry or logs; no legal-equivalence claim for signatures without verification; voice only after verified data handling and always human-confirmed; no central patient index; clipboard only on explicit paste; no paid SDK or service without founder approval; Aesthetics untouched. Default ON after validation with a kill switch; platform claims need device evidence.
