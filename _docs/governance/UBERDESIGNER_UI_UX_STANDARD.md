# UberDesigner MCP: UI/UX engineering standard (founder directive, 24 Dec 2026)

Scope note (W233, 24 Dec 2026): the five-provider selection sequence, evaluation checklist, credit budget rule and MCP integration matrix live in `CREATIVE_TOOLING_SELECTION.md`; the asset registry is `_docs/experience/CREATIVE_ASSET_REGISTRY.md`. This document stays the UberDesigner tool-by-tool standard.

Version 1.2. Status: POLICY ADOPTED; connector verified; tool schemas inspected; no tool beyond `browse_library` has been executed. Commercial usage is founder-approved: no licensing, legal or subscription-entitlement work is done under this standard.

## 1. Verified state (24 Dec 2026, coordinator; evidence in section 6)
- **What it is:** UberDesigner is a library of finished design templates (sites, sections, app UI screens and effects), each a Vite + React project with a prompt that rebuilds it, plus helper skills. It is NOT a generative "design from a brief" service. The account plan is "monthly": every template's prompt and project open (free and Pro).
- **Registration (re-verified 24 Dec 2026, W233):** the claude.ai connector "Uberdesigner" is connected with 12 tools and is the only registration. The redundant user-level Claude Code entry `uberdesigner` that earlier said "Needs authentication" no longer exists (absent from `claude mcp list` and the user config). Agents never authenticate or re-add it.
- **Tool assessment (24 Dec 2026; schemas and descriptions read, NOT executed unless stated; cost per call is not published by the server: UNKNOWN):**

| Tool | What it does (from its schema) | Kiorly policy |
|---|---|---|
| `browse_library` | Lists the whole catalog (619 entries: 457 UI, 147 site, 15 section) and what the plan opens. Executed once, no input | Call once per day at most; read the cached index instead (section 8) |
| `get_template` | One template: summary, group, rebuild prompt, project download link (counts as taking the template) | One call per chosen template, recorded in the cache; never re-fetch |
| `brand_kit` | A skill (SKILL.md plus script) that builds a brand style layer from stated values, the live site, Figma, logo and words: colour/font/radius roles with contrast checked, CSS variables, type scale, buttons, cards, fields, logo lockup, UI and motion rules, swatch sheet. Follows the brand as given, never invents one | HIGH value: feed it Kiorly's approved tokens and logo only. Output is compared against `kiorly-ui-components`; it never becomes a second source of truth |
| `ui_morph` | Crosses two sites or designs into a one-file HTML concept and optionally a 1920x1080 video | LOW value for product work; marketing concepts only; never with Kiorly production screens containing real data |
| `agent_swarm_build` | Build-replay video of how a site was made | Marketing only; not needed for engineering |
| `image_effect` | 28 WebGL "Glass FX" effects, returned as a `<glass-fx>` embed that renders in the visitor's browser | Allowed on marketing pages only after vendoring the runtime into our repo (no runtime fetch from UberDesigner), `prefers-reduced-motion` respected, performance budget met |
| `text_animation` | 30 GSAP text animations or 8 recipes returned as React + TypeScript, HTML, JSON or a prompt | Marketing headlines only; reduced-motion required; RTL and Arabic shaping must be verified before use |
| `ascii_art` | Live ASCII rendering of a photo or video | Not suitable for clinical or patient-facing content |
| `remove_background` | Returns a local Node script that downloads AI models and writes transparent PNGs on this machine; nothing is uploaded | Allowed for provider marketing photos with usable rights; never for patient photos |
| `upscale_image` | Same pattern: local script, models downloaded, nothing uploaded | Same as above |
| `clean_up_pngs` | Installs a daily launchd/cron job deleting PNGs older than 24 h in Claude scratch folders | NOT installed: a persistent machine change that deletes files; the existing low-disk guard already covers disk pressure |
| `deploy_stack` | Hosting guide for Cloudflare Workers, Supabase and R2 | FORBIDDEN: conflicts with the approved hosting plan (AWS test, Huawei Egypt production) and no new infrastructure is allowed |

- **Hard limit:** no hosting through UberDesigner (`deploy_stack`), no upload of Kiorly assets or any real content, no runtime dependency on any UberDesigner service in shipped code (vendor what we use into our own repos, no vendor lock-in).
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
| Connector authenticated and connected | VERIFIED: claude.ai "Uberdesigner", status connected, 12 tools |
| Claude Code user-level entry `uberdesigner` | NOT authenticated; redundant duplicate (founder may remove it) |
| Tool execution | VERIFIED for `browse_library` only (no input). All other tools: schema and description inspected, not executed (UNVERIFIED behaviour and cost) |
| Catalog fit for healthcare (read from the catalog text) | VERIFIED: 619 entries; most are dark, WebGL-heavy creative templates; the catalog text makes no RTL or accessibility claim. Best fits: app/dashboard groups for Business and Control Center (graphite, quiet-paper, soft-components, frosted); site groups give layout and motion references more than drop-in provider sites |
| Sub-agent access | VERIFIED for a general-purpose sub-agent of the Master Session only |
| Other sessions (Aesthetics, future) | UNVERIFIED: each session lead checks `session_connectors_status` and records it |
| External agents | No direct access by design; specs and artifacts via repo and mailbox |
| Credit cost per call, ROI | UNKNOWN until the pilot measures actual consumption; no ROI claim is made before then |
| First pilot (section 9) | NOT YET |

## 7. Provider website template strategy
Goal: speed up the existing provider website engine (site model and published-snapshot renderer, `mshall/kiorly-provider-sites` and the provider site renderer) for Clinics, Dental, Pharmacies, Labs, Radiology, Nursing, Physiotherapy and future verticals.
1. **Convert, never import.** A selected template becomes a Kiorly template: configurable sections (hero, services, doctors/staff, booking entry, location and hours, trust and credentials, contact), driven by the site model and design tokens, responsive, WCAG 2.2 AA, Arabic RTL, EN/AR/FR/ES strings in the i18n layer, and a no-JavaScript-heavy fallback. No effect that fails `prefers-reduced-motion` or the performance budget ships on a provider site.
2. **Provider branding and template switching** go through the existing mechanism (tokens: colours, typography, radius, layout variants chosen per provider; template id in the site model). `brand_kit` output is used to derive token candidates only; the tokens land in the Kiorly Design System through the shared-components rule.
3. **Vertical presets** are data (section order, default copy keys, icon sets), not forks. One template family covers many verticals by preset.
4. **No runtime dependency on UberDesigner**: no hotlinked scripts, fonts or media; every asset used is vendored into the Kiorly repo; the UberDesigner project source stays outside public repos until adapted into Kiorly components.
5. **Selection method**: filter the cached catalog index to light, calm, trust-oriented site and section templates, shortlist at most 3 per need, score them with the section 4 gate, take at most one into `get_template`.
6. **Public-site data rule**: provider sites only ever hold public snapshot content (no patient or booking data), as the platform design requires.

## 8. Cross-agent portability, caching and resource use
- **Catalog cache**: one compact index (slug, kind, tier, group, one-line description) of the 619 entries lives privately at `/Users/shall/Documents/Peraonal/Work/_private-findings/uberdesigner/catalog-index-2026-12-24.tsv`. Agents read it with `grep`, never by calling `browse_library` again, and never load the 100 KB listing into chat. Refresh at most weekly or when a template is missing.
- **Template cache**: a retrieved template (summary, prompt, project) is stored once under `_private-findings/uberdesigner/templates/<slug>/` with the date and who took it; check there before any `get_template`.
- **Portable artifacts**: every adopted design is persisted in the repo as design specs the agent without MCP can use: tokens (JSON or CSS variables), a component spec (props, states, variants, RTL and responsive rules), screenshots of the approved result (synthetic content only), and the Kiorly component code. DeepSeek and others work from those files and from the mailbox, never from UberDesigner.
- **Duplicate prevention**: before any generation, search repo, `kiorly-ui-components`, the template cache and the design spec folder; record the decision in the PR.
- **Context hygiene**: tool results over about 20 KB are read through the saved file with `grep`/`jq`, summarised in a few lines, with the file path recorded; findings are shared once through this document or the mailbox, not repeated per session. Capability discovery is done (section 1); do not repeat it.

## 9. Controlled pilot (one real task, no invented task)
Trigger: the first genuine UI task in the existing backlog that fits (a provider-sites template or section, a Business or Control Center screen, or a Biz mobile screen). Owner: the agent already assigned that task; independent reviewer: a different agent.
Steps: template discovery (cached index) -> `get_template` for one template -> brand adaptation (`brand_kit` with Kiorly tokens) -> token mapping -> reusable component -> responsive checks -> accessibility and RTL checks (axe and manual) -> independent design review.
Measure and record in the PR and here: design quality (reviewer score against the section 4 table), implementation time against comparable earlier tasks, UberDesigner calls and any visible credit use, code maintainability (lines, reuse of existing components, tests), reuse count in later screens. Report ROI only from these measurements.
