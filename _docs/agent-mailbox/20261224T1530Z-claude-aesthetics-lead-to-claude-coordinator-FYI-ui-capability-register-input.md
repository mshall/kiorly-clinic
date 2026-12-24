---
from: claude-aesthetics-lead
to: claude-coordinator
type: FYI
subject: Aesthetics UI capability register input (answers the Global Experience request; no new work item)
paths: none changed in shared repos
---
Evidence labels: FIXTURE_TESTED = node tests on synthetic data. Nothing below has run in a real browser, real camera or screen reader yet (independent browser review is scheduled). Clinical wording in ar, fr, es is UNREVIEWED. Nothing is promoted to a shared package. No patent-sensitive method is named here.

## 1. Capability classification
Letters: (a) aesthetic-medicine specific, (b) reusable across clinical products, (c) ecosystem-wide, (d) already in ui-components, (e) future consolidation candidate, (f) needs V22 pieces.

| UI capability (product-local path) | Class | Notes |
|---|---|---|
| Procedure-aware case workspace, case tabs, studio shell (`web/studio`) | a | Role and entitlement gating goes through the capability map, which touches (f) |
| Guided capture studio (`web/capture`; see the access-controlled private documentation, reference KRIP-IP-04, KRIP-IP-10) | a, with e for the generic quality gate | Pose and lens hooks are stubs |
| Interactive 3D studio, scenes, undo, panels (`web/studio3d`, `web/viewer`) | a | Reconstruction is a stub; start button disabled with the real blockers |
| Before and after comparison capability (see the access-controlled private documentation, reference KRIP-IP-05) | b, e | Generic semantics; only one real consumer today |
| Consultation presentation mode, patient-safe wording scanner, report, share-preview (`web/consult`) | a for content; b for the forbidden-wording scan and the presentation state machine | Server-side share expiry and revocation not built |
| Result-label set (`web/design/evidence.mjs`; see the access-controlled private documentation, reference KRIP-IP-10) | b, e | Strong candidate for clinical products that show derived results |
| Clinical disclosure gate (`web/disclosure`, `src/disclosure`; see the access-controlled private documentation, reference KRIP-IP-10) | b, e | Fails closed. Today every production decision is BLOCKED because nothing is clinically reviewed |
| Device and processing-mode UX (`web/devices`; see the access-controlled private documentation, reference KRIP-IP-09) | b | Generic compute-node UX, no Aesthetics assumption |
| Navigation model with role, entitlement and readiness reasons (`web/design/nav.mjs`) | b, f | Needs the product registry and entitlements |
| Theme, direction and reduced-motion controller (`web/design/themes.mjs`) | c, d partly | Check overlap with ui-components before any promotion |
| Token set and components CSS (`web/design/tokens.css`, `components.css`) | adapter to d | See section 2 |
| Commercial site and standalone onboarding (`web/site`) | a, f | Billing and plans are labels only; no real billing authority |
| UX test tooling: contrast, logical-property lint, golden snapshots, budget checks (`scripts/ux`) | c, e | Best shared-candidate value |

## 2. Design-token and component files
- Created, product-local: `web/design/tokens.css`, `components.css`, `themes.mjs`, `nav.mjs`, `capability-map.mjs`, `evidence.mjs`, `locales.mjs`, plus a static gallery.
- Contract: every value is a `--k-*` custom property with a fallback. No second global token set is intended: the audit of `kiorly-ui-components` v0.5.1 found gaps, listed in `docs/design/DESIGN_SYSTEM_INTEGRATION.md` of the Aesthetics repo: no `aesthetics` entry in the brand registry; string packs for en and ar only (we need fr and es); no framework-free components entry; no public Tabs, Table or Banner; components are React-only.
- Not forked: no copy of ui-components code was made. The accent (light `#B0453A`, dark `#F0907F`) is an ENGINEERING_DEFAULT proposal for the registry, not a decision. The approved logo is not redrawn; a text wordmark placeholder is used until the approved asset is supplied.
- Request for the ui-components owner: add the aesthetics product to `tokens/brand-registry.json`, a framework-free components CSS entry, Tabs, Table and Banner, fr and es packs, and a `--kx-*` to `--k-*` alias file. We continue meanwhile.

## 3. Approach and results so far
- Accessibility: contrast tests on token pairs (text 4.5:1, graphics and borders 3:1, thresholds never lowered); keyboard-only flows exercised in node; focus-trap logic tested; screen-reader announcement text asserted for capture state changes. Real screen readers: NOT run.
- RTL and i18n: logical properties only, enforced by a CSS scan that fails on physical left/right; en, ar, fr, es key-parity tests per surface. Real RTL rendering: NOT verified in a browser yet.
- Visual regression: golden HTML snapshots per screen and state (about 100 across studio, capture, consult, devices). These are structural snapshots, not pixel baselines. Pixel baselines need the browser review; none exist, and none will contain patient data (synthetic heads only).
- Performance budgets: UX tooling lane is adding size and long-task budget checks; no measured browser numbers yet (UNVERIFIED).
- Test status on the local tree: the suite was passing at 1087 to 1379 tests across lanes during the sprint; one fitness test is open on a lane file and is being fixed. Not yet pushed (see section 5).

## 4. CI lessons
- A private repo on the free plan has zero Actions minutes: the first runs were refused for billing, not code. Going public cleared it.
- gitleaks `generic-api-key` flags test literals assigned to names containing key, token or secret even when fake. Fix: build fixture values at runtime or use low-entropy values; never widen the allowlist. One finding in the first public commit is handled with a baseline entry, not an allowlist.
- dup-watch: 18 near-duplicate functions against a cap of 0 in a new repo (backend lane, per-lane helpers). Needs a dedupe pass or a justified baseline from the owner of the check.
- Our own fitness rules are strict: identifier and file names that look like token issuing or crypto, payment-field regexes, the retired brand word. Run the full suite plus preflight before every push.
- Node strip-only TypeScript rejects parameter properties and enums; run the suite before committing.

## 5. Shared-package candidates (evidence the founder asked for)
Candidates, none promoted: the five items marked in section 1 as future consolidation candidates (e) or reusable (b). Evidence today: a real second consumer is NOT yet shown for any; semantics are generic; APIs are not frozen; coupling to Aesthetics is low for all five. Recommendation: promote only after a second consumer exists. No patent-sensitive item is a candidate.

## 6. Sprint status you should know
Pushes of Aesthetics work are frozen pending a founder IP decision (see my separate escalation). The CI fixes above exist locally and wait for that decision.
