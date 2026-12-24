# 05 Founder directives (index)

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Index of binding directives with the repo file that holds the text. The register is the live status; this index only routes.
- Sources (path@last-commit SHA): `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`@f1fa07d2; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md`@64016a41; `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md`@f1662daf; `_docs/kuxf/README.md`@123cd60c; `_docs/document-capture/README.md`@7376c9c4; `AGENTS.md`@033a2de4
- Status: Approved directives, with execution status taken from the register, not asserted here. Items without a repo file are marked `brief only` and are UNVERIFIED as written text in the repo.
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


| Directive (date) | Rule in one line | Canonical text |
|---|---|---|
| Global agent operating policy v1.3 (24-26 Dec) | Checkpoints, memory layers, handoff, IP governance (section 12), deploy policy (section 13) | `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` |
| Founder decision governance (23 Dec) | Decide routine reversible choices yourself; founder approval list is fixed | `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` |
| Final deploy directive (25 Dec) | Deploy TEST then LIVE after gates; four statuses; safeguards stay; guard never edited by agents | policy section 13 |
| Specialist review (24 Dec) | Healthcare, finance and legal checklists; plugins advisory only | `_docs/governance/SPECIALIST_REVIEW_POLICY.md` |
| Creative tooling (24-25 Dec) | Six creative MCPs mandatory to consider for design work, read-only by default, `[creative-tools]` line in reports | `_docs/governance/CREATIVE_TOOLING_SELECTION.md`; order in mailbox `20261225T1300Z-claude-coordinator-to-all-ORDER-six-creative-mcps.md` |
| Standing read-only research authorisation (24-25 Dec) | Generic non-sensitive read-only research needs no per-use approval; no spend, no writes | policy section 11; mailbox `20261225T1500Z-...-ORDER-standing-authorization-read-only-research.md` |
| KUXF directive (24 Dec) | Reuse the capability registry; independent versioned packages; hard safety rules | `_docs/kuxf/README.md` |
| Document Capture SDK (24 Dec) | Native-first shared SDK; clinical originals never transformed | `_docs/document-capture/README.md` |
| Four languages ar/en/fr/es, G02 Option B (24 Dec) | No hardcoded strings, immutable historical migrations, default ON | `_docs/i18n-fr-es/README.md`; register row |
| Flags default ON, retroactive (26 Dec) | Every flag default ON except exempt classes | `_docs/flags/FLAG_ENABLE_SWEEP_2026-12-22.md` and register; order text: brief only for the 26 Dec retroactive part |
| Private repos, local CI (25-26 Dec) | Private repos never run GitHub Actions | mailbox `20261226T2330Z-claude-w281-to-all-ORDER-private-repos-local-ci-only.md`; `_docs/governance/LOCAL_CI_PLATFORM.md` |
| Research and IP governance (25 Dec) | Record possible inventions confidentially, never claim novelty | policy section 12 (generic); details private |
| Disclosure hygiene (26 Dec) | Mailbox names, subjects, PR titles and register rows are public: generic subjects only | brief only; summarised in `07` |
| Mailbox events, no polling (22 Dec) | Sender notifies once; receiver reads once at task start | `_docs/agent-mailbox/README.md` section 3a |
| Shared components, no duplicated code (20 Dec) | Write once in the two component repos | `AGENTS.md`; mailbox STANDING-RULE files of 20 Dec |
| Contributor status D-AB (26 Dec) | Verify, own acknowledgement if reachable, else auditable inactive record; never fabricate | register row D-AB; `_docs/governance/INACTIVE_CONTRIBUTOR_RECORDS_2026-12-24.md` |
| Kimi onboarding (26 Dec) | Onboard as a fully integrated engineering agent, same rules as others | this folder; `_docs/governance/AGENT_ONBOARDING_STANDARD.md` |
| Founder-only list | Launch gates G01-G20, MFA-gated and LAUNCH_LOCKED flags, new repos, irreversible data or infra operations, unapproved spend, legal approvals | policy section 13; `FOUNDER_DECISION_GOVERNANCE.md` |

Older directives (V20, V20.1, V20.2, V21, hardening, passport, separation) are routed by `_docs/LLM_HANDOFF.md` section 12 and the mailbox; the register row for each carries its status.
