# UberDesigner MCP: UI/UX engineering standard (founder directive, 24 Dec 2026)

Version 1.0. Status: POLICY ADOPTED; tool capabilities UNVERIFIED (see section 1).

## 1. Verified state (24 Dec 2026, coordinator; evidence in section 6)
- **What it is:** UberDesigner is a library of finished design templates (sites, sections, app UI screens and effects), each a Vite + React project with a prompt that rebuilds it, plus helper skills. It is NOT a generative "design from a brief" service. The account plan is "monthly": every template's prompt and project open (free and Pro).
- **Two registrations exist.** (1) The claude.ai connector "Uberdesigner" (id `c0140fc5-865b-49b5-9b6f-ce045362c8e0`): connected, 12 tools. This is the working one. (2) A user-level Claude Code entry `uberdesigner` in `~/.claude.json` (HTTP `https://uberdesigner.ai/api/mcp`): it still says "Needs authentication". It duplicates (1); it is redundant and can be removed by the founder (`claude mcp remove uberdesigner -s user`) or authenticated with `/mcp`. Agents must not authenticate it themselves.
- **Tools (12):** `browse_library`, `get_template`, `brand_kit`, `ui_morph`, `deploy_stack`, `agent_swarm_build`, `image_effect`, `text_animation`, `ascii_art`, `remove_background`, `upscale_image`, `clean_up_pngs`. Library entries relevant to health UI exist (health dashboards, widgets, body-scan, wellness landing pages); none of them is a Kiorly component.
- **Hard limit:** `deploy_stack` (hosting) and any upload or image tool send content to a third party. They are forbidden for Kiorly work (no hosting, no uploads of Kiorly assets or real content).
- Sign-in is a human step. Agents never ask for, store or paste tokens or codes.
- External agents (DeepSeek, Cursor, Codex, Kimi) do not get Claude connectors. They use UberDesigner only through a Claude session handing them reviewed design specs and artifacts via the mailbox or the repo.

## 2. When to use it (and when not)
Use for: design inspiration and starting points for new screens, layout and motion references, marketing and provider-site pages, mobile and responsive alternatives, and on-brand restyling through `brand_kit` (which reads Kiorly's own brand and never invents one), where it measurably improves quality or speed. The Kiorly Design System (`kiorly-ui-components` tokens and components) stays the single source of truth; a template is a reference to map onto it, never a replacement. Do not use it for: production component code that already exists in `kiorly-ui-components`, security or clinical logic, anything involving real data, or anything the existing design system already solves. One design generation per need: search the repo, `kiorly-ui-components` and prior outputs first; never regenerate an existing design.

Scope of use: Kiorly for Business (all verticals), Patient web and mobile, Biz mobile, Marketplace, Control Center, Provider Websites, Growth, and Aesthetics once its track is active (the Aesthetics sprint may use it inside its own window).

## 3. Hard rules
1. No credentials, tokens, patient data, PHI, real clinic or provider data, production URLs, internal findings, or unreleased commercial terms in any prompt, image or file sent to UberDesigner. Use synthetic text and placeholder names only. Treat the service as an external third party; everything sent may be stored.
2. Keep the approved brand: Kiorly name only (never the legacy brand word), the approved logo and waveform mark with per-product accent, and the existing design tokens and components from `mshall/kiorly-ui-components`. A generated design that introduces new colours, fonts, spacing scales or component variants is a proposal, not a decision: map it onto existing tokens or propose an additive token/component change through the shared-components rule.
3. Never replace a production-ready component with generated output. Generated designs are references; implementation reuses existing components and extension points. Breaking changes follow semver plus a mailbox migration note.
4. Third-party and licensed assets: verify licence and provenance of any generated asset before it enters a public repo. Most Kiorly repos are public.
5. No extra spend: no new subscription, plan or paid credit. Cap use to what the founder-provided account allows; stop and report if a quota or paywall appears. Do not loop generations.
6. Do not interrupt P0/P1 engineering, separation or CI work; UI/UX design use follows existing priorities.

## 4. Acceptance gate before any generated design is implemented
| Check | Requirement |
|---|---|
| Brand | Kiorly logo, tokens and components only; reviewer compares against `kiorly-ui-components` |
| Accessibility | WCAG 2.2 AA: contrast, focus order and visible focus, target size, keyboard path, labels, no colour-only meaning, motion respects reduced-motion |
| RTL | Arabic RTL mirrored layout verified (see `Docs/UX03_ARABIC_RTL_QA.md`); bidi rules for mixed Arabic and English; numbers and codes in their own spans |
| i18n | English, Arabic, French and Spanish string expansion fits; no text baked into images |
| Responsive | Phone, tablet, desktop; Biz mobile and Patient mobile native constraints |
| Consistency | Same pattern as sibling screens across web and mobile |
| Data safety | Evidence that only synthetic content was sent |
| Review | Independent reviewer (not the author) signs the checklist in the PR |

## 5. Workflow
1. Check existing design and components (no duplicates). 2. Generate with UberDesigner using synthetic content, record prompt summary and output reference in the PR (no secrets). 3. Map to tokens and components; open additive component PRs only through the shared-components rule. 4. Run the gate in section 4. 5. Implement with existing components; tests per the engineering checks (journeys, roles, RTL). 6. Record evidence labels (UNVERIFIED, FIXTURE_TESTED, CI_VERIFIED).

## 6. Evidence (24 Dec 2026, Master Session)
| Item | Result |
|---|---|
| Connector authenticated and connected | YES: claude.ai "Uberdesigner" connector, status connected, 12 tools (`session_connectors_status`) |
| Claude Code user-level entry `uberdesigner` | NOT authenticated (duplicate of the connector; redundant) |
| Tool execution | YES: `browse_library` returned the library (about 100 KB, plan "monthly", every template prompt and project open). The call takes no input, so nothing about Kiorly was sent |
| Smoke test with synthetic requirements | PARTIAL: only the no-input library call was run. `get_template` and `brand_kit` were NOT run (they count as taking a template or read brand inputs; run them only for a real, reviewed Kiorly task) |
| Sub-agent access (Master Session's own sub-agents) | YES for a general-purpose sub-agent: it can load the three tools through ToolSearch. Access is per session and per agent type; it is not assumed for other sessions |
| Other sessions (Aesthetics, future sessions) | UNVERIFIED: a claude.ai connector must be enabled for each session; each session lead checks `session_connectors_status` and records the result |
| DeepSeek and other external agents | NO direct access by design; they consume design specs and artifacts through the repo and the mailbox |
| Limitations found | Not a generative brief-to-design tool; `deploy_stack` and upload tools forbidden; large outputs (100 KB) must be read through a file, not the chat; no Arabic RTL or WCAG guarantee in templates (every design passes the section 4 gate) |
| First pilot (one real Kiorly screen, gate passed) | NOT YET |
