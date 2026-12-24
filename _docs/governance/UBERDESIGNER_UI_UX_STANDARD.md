# UberDesigner MCP: UI/UX engineering standard (founder directive, 24 Dec 2026)

Version 1.0. Status: POLICY ADOPTED; tool capabilities UNVERIFIED (see section 1).

## 1. Verified state (24 Dec 2026, coordinator)
- Server `uberdesigner` is declared once in the user-level Claude Code config (`~/.claude.json`, `mcpServers`), type HTTP, URL `https://uberdesigner.ai/api/mcp`, no credentials in the config. Being user-level, every local Claude Code session on this Mac can see it.
- `claude mcp list` reports: **Needs authentication**. Nobody has completed the sign-in, so no tool list, capability or limit has been observed. Do not describe UberDesigner tools, quotas or output formats until a session has called `tools/list` after sign-in and recorded the result in the evidence section below.
- Sign-in is a human step (`/mcp` in a Claude Code session, then Authenticate). Agents never ask for, store or paste tokens or codes.
- External agents (DeepSeek, Cursor, Codex, Kimi) do not get this server through Claude Code config. They use UberDesigner only through a Claude session handing them reviewed outputs via the mailbox.

## 2. When to use it (and when not)
Use for: new screen concepts, layout exploration, visual variants, responsive and Arabic RTL mockups, empty/error/loading states, marketing and provider-site pages, and design critique, where it measurably improves quality or speed. Do not use it for: production component code that already exists in `kiorly-ui-components`, security or clinical logic, anything involving real data, or anything the existing design system already solves. One design generation per need: search the repo, `kiorly-ui-components` and prior outputs first; never regenerate an existing design.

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

## 6. Evidence (to fill after sign-in)
| Item | Result |
|---|---|
| Authenticated | NOT YET (needs founder sign-in via `/mcp`) |
| `tools/list` captured | NOT YET |
| Capabilities and limits (rate, quota, formats) | UNKNOWN |
| Sub-agent access | to be tested after sign-in |
| First pilot (one screen, synthetic data, gate passed) | NOT YET |
