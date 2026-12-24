# Creative tooling selection standard (five providers)

Version 1.0 (W233, 24 Dec 2026, founder design directive). Status: POLICY PROPOSED for coordinator adoption; capability facts below are MEASURED by one read-only call per tool. This document EXTENDS `UBERDESIGNER_UI_UX_STANDARD.md` (which stays the standard for UberDesigner tool by tool) and `KIORLY_GLOBAL_EXPERIENCE_STANDARD.md`. It does not replace either. The creative asset registry is specified in `_docs/experience/CREATIVE_ASSET_REGISTRY.md`.

Public repo: no asset files, no subscription identifiers, no account details, no entitlement numbers. Plan limits are read live from each provider's own tool (section 3), never copied here.

## 1. Principles (unchanged by the directive)
1. Order: existing Kiorly component or asset first (`kiorly-ui-components`, brand and icon registries, the asset registry), then the best external provider, then adapt to the design system, validate, register for reuse.
2. A creative tool is a source of references and starting points. It never replaces a production component, never becomes a runtime dependency without an approved decision, and is not a clinically validated engine (no anatomical reconstruction, no outcome prediction, no guaranteed Aesthetics outcome).
3. Synthetic content only into any provider. No PHI, patient or provider real data, credentials, production URLs or findings.
4. Optional visual work never blocks a launch gate, separation work or CI.
5. Public repos hold only our own adapted code and generic metadata. Paid raw files stay outside public repos (see the asset registry, section 4).

## 2. MCP integration matrix (verified 24 Dec 2026)
Endpoints are public vendor URLs. Auth is each founder's own OAuth login (human step); it cannot be shared, copied or re-entered by agents. Cost classes: R = read-only metadata, D = download of vendor files (counts against a download allowance), G = generation or render (credits), W = writes into the founder's vendor workspace (files, versions, publish).

| Provider | Endpoint, transport | Where available | Tools | Returns source or editable files? |
|---|---|---|---|---|
| UI8 | `https://mcp.ui8.net/mcp`, HTTP | Claude Code user level (new sessions). Not a claude.ai connector (UNVERIFIED for chat) | 17 | Yes via `ui8_fetch_product` (the vendor ZIP: Figma, PSD and so on; code only if the product ships it) and `ui8_fetch_photo` (raw photo, signed link plus curl command). Browsing returns references only |
| Spline | `https://mcp.spline.design/mcp`, HTTP | Claude Code user level (new sessions) | 52 | Authoring happens inside a Spline file (needs `spline_create_file` or `spline_open_file`); `2d_export_html` returns HTML and CSS; 3D scenes publish through Spline exports (a runtime dependency: needs an approved decision, criterion 7); no local scene file seen without an export step |
| HorizonX | `https://horizonx.so/api/mcp`, HTTP | Claude Code user level (new sessions) | 9 | Yes: `export_component` (HTML, Svelte or React code, uses export allowance), `download_library_item` (temporary links), `get_design_md` (design-system tokens as text). Search and detail calls return metadata, parameters and preview links only |
| 21st.dev | `https://21st.dev/api/mcp`, HTTP | Claude Code user level (new sessions) | 5 | Code is obtained through `find` with an id (draws on the plan allowance, NOT executed by W233); `find` and `show` return preview images and links only |
| UberDesigner | `https://uberdesigner.ai/api/mcp` | claude.ai connector (all Claude sessions that enable it) | 12 | Yes via `get_template` (project download link and rebuild prompt) and skill tools; full tool table in the UberDesigner standard section 1 |

"New sessions": the four user-level servers are read when a Claude Code session starts. A session opened before they were added does not have their tools; start a new session or resume after reload. A one-off workaround from any Bash call is headless Claude Code with an explicit tool allowlist (read-only tools only), for example `claude -p "<prompt>" --allowedTools mcp__ui8__ui8_whoami`. Each headless run costs about 10 seconds of start-up and counts as normal tool calls against the provider's daily limits.

### 2.1 Tool list, purpose and cost class

**UI8 (17):** `ui8_whoami` (account, scopes, daily limits) R; `ui8_suggest_references` (products worth designing from, by query) R; `ui8_find_product` (by link, id or name) R; `ui8_product_contents` (ZIP listing without download: file types, folder tree) R; `ui8_product_reference` (product text and preview images) R; `ui8_search_photos`, `ui8_similar_photos`, `ui8_photo_categories` (RAW stock photo library) R; `ui8_craft_guide`, `ui8_design_guide`, `ui8_electric_guide` (rule texts) R; `ui8_electric_control` (docs for one control of the Electric HTML control kit) R; `ui8_electric_install` (puts the kit into a project folder) D; `ui8_fetch_product` (product files into a folder) D; `ui8_fetch_photo` (raw photo) D; `ui8_electric_request` (asks UI8 for a missing control) W; `ui8_logout` (revokes the token: never call).

**Spline (52):** account and files: `spline_profile` R; `spline_canvas`, `spline_create_file`, `spline_open_file` W. 3D read: `3d_get_scene`, `3d_get_scene_mcp`, `3d_get_objects`, `3d_analyze_scene` (performance report), `3d_analyze_reference`, `3d_plan_reference`, `3d_compare_reference`, `3d_get_comments`, `3d_get_html_content`, `3d_list_versions`, `3d_take_screenshot`, `3d_set_view`, `3d_load_skill` (guidance modules: authoring guide, DSL reference, materials, animation, interactivity, physics, scene optimization and more) R. 3D write: `3d_run_code` (create, edit, animate anything), `3d_set_html_content`, `3d_edit_html_content`, `3d_match_camera`, `3d_restore_version`, `3d_reply_to_comment`, `3d_resolve_comment`, `3d_publish_export` (makes the scene live on a public link: founder decision per use) W. Generation and render: `3d_generate_3d_model`, `3d_generate_image`, `3d_render_path_traced`, `3d_render_video` G (credits), `3d_get_generation` (poll a job) R. 2D (Hana) design: `2d_get_scene`, `2d_get_object`, `2d_get_canvas_state`, `2d_find_space`, `2d_review_frame`, `2d_list_versions`, `2d_load_skill` R; `2d_write_html`, `2d_add_objects`, `2d_update_objects`, `2d_move_objects`, `2d_delete_objects`, `2d_duplicate_objects`, `2d_recolor`, `2d_resize_frame`, `2d_reserve_frames`, `2d_update_scene`, `2d_upload_assets`, `2d_restore_version` W; `2d_generate_images`, `2d_edit_image` G; `2d_export_html` D (source out).

**HorizonX (9):** `browse_catalogue` (live counts and newest, popular, trending) R; `search_components`, `get_component` (parameters, supported frameworks, preview video, editor link) R; `search_library`, `get_library_item` R; `get_quota` (remaining exports and downloads) R; `get_design_md` (tokens for a Library design system) R; `export_component` D (code, export allowance); `download_library_item` D (temporary links, download allowance).

**21st.dev (5):** `find` (search sections of real landing pages, React and shadcn components, themes, templates, brand logos; code by id) R, code retrieval uses allowance; `show` (puts options in front of the user to pick) R; `check` (reviews UI code against 21st's design rules: motion, responsive layout, typography, tokens, accessibility; NOT executed) R; `create` (make something new when `find` has nothing close) G; `more` (usage, bookmarks, teams, publishing and editing, video exports; `get_usage` executed) R, other actions W.

**UberDesigner (12):** see the UberDesigner standard section 1 (`browse_library`, `get_template`, `brand_kit`, `ui_morph`, `agent_swarm_build`, `image_effect`, `text_animation`, `ascii_art`, `remove_background`, `upscale_image`, `clean_up_pngs`, `deploy_stack`; the last two stay forbidden or not installed).

### 2.2 Proof that tools return usable material (one call each, 24 Dec 2026)
| Provider | Calls made | Result | Label |
|---|---|---|---|
| UI8 | whoami, suggest_references, find_product, product_contents, photo_categories | Product records (name, author, public page and card image links); ZIP listing with totals by file type, folder tree and per-entry size; 21 photo categories with counts; no price, licence or download URL in browse results; the sampled medical dashboard kit contained one Figma file only (no code) | MEASURED |
| HorizonX | get_quota, browse_catalogue, search_components, get_component | Catalogue counts (about 900 components: components, shaders, textures, logos, mockups, cursors; about 6,300 Library items); search hits with summary and preview video; component detail with 10 adjustable parameters and export to HTML, Svelte and React; no code until `export_component` | MEASURED |
| 21st.dev | find, show, more(get_usage) | 8 section results with preview images and links; no source, registry JSON or install command in search results; usage report shows plan and credit balance | MEASURED |
| Spline | spline_profile, 3d_load_skill | Plan and daily call counter; guidance text returned (part 1 of 3 of the authoring guide) without any open file; scene tools need a file | MEASURED |
| UberDesigner | browse_library (24 Dec, coordinator) | 619-entry catalogue | MEASURED earlier |
Not executed (UNVERIFIED behaviour): every download, export, generation, render, publish and write tool in all five providers.

### 2.3 What needs manual interaction
OAuth sign-in per provider (founder, browser; one login per provider, covers every session on this machine, so all agents spend the same allowances). Any `publish`, public export, `deploy` or vendor-workspace write needs the founder's decision. Spline needs a file created or opened before scene tools work. 21st `show` is a user-choice step: in a headless run it only returns data.

### 2.4 Overlaps and where they are resolved
| Need | Overlapping providers | Rule |
|---|---|---|
| Landing and marketing page layouts | UberDesigner, 21st.dev (sections), UI8 (kits) | UberDesigner first for whole pages and provider sites; 21st.dev for a single section or component; UI8 only when a premium kit has the screen type nobody else has |
| React components | 21st.dev, HorizonX, UberDesigner (UI templates) | Existing `kiorly-ui-components` always first; then 21st.dev (shadcn aligned); HorizonX only for effects |
| Backgrounds, shaders, textures, cursors, mockups | HorizonX, UberDesigner `image_effect` | HorizonX first (parameter-based, exports React); reduced-motion fallback mandatory |
| App and mobile UI screen design | UI8, UberDesigner app groups, Spline 2D | UI8 for Figma-grade mobile references; UberDesigner for coded reference; Spline 2D only if the design needs interactive 3D |
| 3D | Spline, HorizonX Library (models, environments) | Existing asset first (registry); HorizonX Library for static models; Spline for interactive scenes |
| Photography and illustration | UI8 RAW photos, HorizonX Library images | Never identifiable people in clinical claims; licence recorded in the registry; synthetic or stock only |
| Design tokens from a design system | HorizonX `get_design_md`, UberDesigner `brand_kit` | Candidates only; map onto Kiorly tokens; `kiorly-ui-components` stays the source |

## 3. Provider responsibility (hypothesis checked against the tools)
| Provider | Hypothesis | Verdict | Use it for | Do not use it for |
|---|---|---|---|---|
| 21st.dev | UI components | CONFIRMED (sections, React and shadcn components, themes, templates, logos; plus a design-rules `check`) | Single sections and components, theme ideas, the `check` tool as an extra review of our own code | Production components that exist in `kiorly-ui-components`; clinical forms |
| UI8 | Premium design and mobile UI | CONFIRMED with a limit: mostly Figma-grade kits and stock photos, little code | Mobile and dashboard references, icon and illustration sets (licence checked), RAW photography, the Electric HTML control kit as reference | Source of runnable code; anything needing a licence check we cannot do |
| HorizonX | Interactive components, shaders, effects | CONFIRMED, plus Library (3D, mockups, design systems with DESIGN.md) | Hero and marketing effects, textures, mockups, cursors, design-system token candidates | Clinical screens; effects without reduced-motion fallback |
| UberDesigner | Site templates, landing pages | CONFIRMED (plus brand and effect skills) | Provider sites, landing pages, Business marketing, `brand_kit` | See the UberDesigner standard |
| Spline | Interactive 3D | CONFIRMED and wider: also a 2D design canvas and AI generation | Marketing 3D, onboarding illustrations, non-clinical product visuals | Anatomical or Aesthetics outcome visuals presented as real; runtime dependency in clinical flows |
No provider is clinically validated. Aesthetics visuals made with these tools are illustrations, never predictions.

## 4. Selection sequence (apply in order; record each step in the PR or claim)
1. **Need**: one sentence, product, surface, locales, constraints (RTL, reduced motion, performance budget).
2. **Registry check**: search `kiorly-ui-components` (components, tokens, `brand-registry.json`), the icon registry, the Experience Coordination Register and the creative asset registry. Reuse found: stop here.
3. **Provider choice**: pick the first provider from the table in 2.4 that fits; at most two providers compared per need. Discovery calls only (R class) until a candidate is chosen.
4. **Duplicate check**: confirm in the asset registry that the candidate was not already taken (dedupe rule, registry section 3).
5. **Budget check**: read the provider's own allowance tool and apply the credit budget rule (section 6). One taking call (D or G class) per chosen asset.
6. **Take**: into a private scratch location outside any repo; record the registry row immediately (before adapting).
7. **Adapt**: map to Kiorly tokens and existing components through the shared-components rule; vendor everything we ship; no hotlinks.
8. **Validate**: evaluation checklist (section 5).
9. **Register for reuse**: update the registry row (status, products, versions, reviewer) and, if it became a component or token, the Experience Coordination Register row.

## 5. Evaluation criteria checklist (all items before an asset is used in a product)
| # | Criterion | Pass condition |
|---|---|---|
| 1 | Fit | Solves the stated need; clinical safety and clarity beat decoration |
| 2 | Brand | Kiorly logo, tokens, per-product accent only; no new palette without approval |
| 3 | Licence and provenance | Usage right recorded by the founder's decision for this product class; public repo use confirmed per asset; no restricted third-party file in a public repo |
| 4 | Accessibility | WCAG 2.2 AA, axe clean, keyboard path, no colour-only meaning, `prefers-reduced-motion` honoured, no flashing |
| 5 | i18n and RTL | en, ar, fr, es expansion; Arabic RTL mirrored except clinical left and right and imaging; no baked-in text |
| 6 | Performance | Within the product's budget on a mid-range mobile profile; no layout shift; heavy 3D and shaders lazy-loaded with a static fallback |
| 7 | Security and privacy | No third-party runtime, tracker or hotlinked script; no data leaves; dependencies audited; content security policy compatible |
| 8 | Maintainability | Few new dependencies, typed, tested, documented extension point; no fork of an existing component |
| 9 | Frameworks | Matches the product stack (React web, native mobile, static provider sites); a Spline or WebGL scene never in a no-JavaScript surface |
| 10 | Data safety | Only synthetic content went into the provider (evidence in the PR) |
| 11 | Independent review | Reviewer is not the author; signs this table in the PR |

## 6. Credit and allowance budget rule (PROPOSED numbers, founder may change)
- Discovery (R class) is free in credits but not in calls: UI8 and Spline have daily call limits. Use the cached index and the registry first; one search per need.
- Taking (D) and generating (G) are budgeted per period from each provider's own allowance tool (`ui8_whoami`, HorizonX `get_quota`, 21st `more` usage, `spline_profile`). Before any D or G call read the allowance; never act when remaining is under 30 percent of the period allowance unless the coordinator approves in the mailbox.
- One agent task uses at most 10 percent of a period allowance. Premium or low-count allowances (HorizonX premium downloads, 21st credits, Spline renders and generations) need a one-line justification in the claim.
- One taking call per asset, no retries in a loop, no regeneration of an asset that exists. A failed taking call is reported, not repeated, until a new reason exists.
- No new plan, pack or top-up purchase by an agent, ever.
- Every taking call is recorded in the registry within the same task (provider, date, allowance before and after).

## 7. Cross-agent access
- Claude sessions started after the registration have the four user-level tools; UberDesigner comes from the connector. Check which tools your session actually has before claiming access (`claude mcp list` from Bash lists connection health; your own tool list shows what you can call).
- External agents (DeepSeek and others) do not share Claude's logins. Steps and fallback are in `_docs/agent-mailbox/20261224T1320Z-claude-w233-to-deepseek-REQUEST-creative-mcp-access.md`. Never read or copy another tool's credential store.
- Asset drops for agents without access go through a Claude session as files plus a registry row, never through chat paste.

## 8. Findings from the 24 Dec verification (generic)
- The redundant user-level `uberdesigner` entry is gone (checked in `claude mcp list` and the user config); only the claude.ai connector remains.
- No duplicate registrations across the four new servers. No project-level MCP configuration files exist in the Kiorly repos checked.
- Existing open Claude sessions need a restart or resume to see the four user-level servers.
- Allowances are shared by every agent through one login each; the budget rule in section 6 is the control.
- Headless Claude Code prints a sign-in end notice dated 25 Dec 2026: a founder renewal action, not an agent action. Headless use depends on it.
- UI8 browse results carry no licence field: licence must be read from the product page by a human before taking.
