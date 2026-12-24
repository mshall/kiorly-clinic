# Creative asset registry (extension of the Experience Coordination Register)

Version 0.2 (W233 24 Dec 2026; W251 25 Dec 2026: Forge provider code, prototype type, proposed ROI columns in 3.1). PROPOSED for coordinator adoption. Standard: `_docs/governance/CREATIVE_TOOLING_SELECTION.md`. This extends `EXPERIENCE_COORDINATION_REGISTER.md` (capability rows `EXP-nnn`); it does not replace it and does not duplicate component, token or icon registries.

## 1. What already exists (audited 24 Dec 2026, CODE-READ)
| Registry | Where | Covers | Gap for creative assets |
|---|---|---|---|
| Experience Coordination Register | Clinic `_docs/experience/EXPERIENCE_COORDINATION_REGISTER.md` | Capabilities and consolidation (`EXP-nnn`: components, patterns, tokens, provider templates) | No row type for an external asset, its source platform, licence status or download date |
| Brand and token registry | `kiorly-ui-components` `tokens/brand-registry.json` | Brand names, palette, per-product accent | Tokens only |
| Component and extension API | `kiorly-ui-components` `src/`, `docs/EXTENDING.md` | Shipped components and extension points | Does not track provenance of adapted external work |
| Icon registry | Clinic `Design/clinical-os/implementation-assets/icons/icon-registry.json` | Clinical OS icons | Icons only; no shared icon set decision (EXP-017) |
| Provider catalogue cache | private `_private-findings/uberdesigner/` | UberDesigner catalogue index and template cache | One provider only, private, no cross-provider dedupe |
No creative asset registry exists. Decision: add one, in two layers, linked to the register by id.

## 2. Two layers
1. **Public layer (this file plus a table in the register when the first row exists):** generic metadata only: asset id, type, provider name, version label, frameworks, approved usage, products, status fields, owner, date. No file, no price, no plan or account data, no vendor URL that exposes an entitlement, no restricted source. Rows may exist only for assets whose use and listing is permitted; otherwise the public row says `private: see registry` and carries only the id and approved usage.
2. **Private layer:** `/Users/shall/Documents/Peraonal/Work/_private-findings/design-2026-12-25/creative-asset-registry.tsv` (same columns plus vendor product reference, exact licence note, allowance before and after, and the local scratch path of the raw file). Raw paid files live only in the private scratch folder named in the row, never in a repo.
Links: an adopted asset that became a Kiorly component, token or template gets an `exp_id` pointing to its `EXP-nnn` row; the register row cites the asset id.

## 3. Fields
| Field | Meaning |
|---|---|
| `asset_id` | `CA-<provider code>-<nnnn>`; provider codes: `UI8`, `SPL`, `HZX`, `T21`, `UBD`, `FRG` (Forge by UI8), `OWN`; ids are never reused |
| `source_platform` | Provider name |
| `source_ref` | Provider's own product, component or template slug or id (private layer: exact; public layer: omit if it reveals an entitlement) |
| `type` | prototype (disposable, reference-only; never `IN_USE`), component, section, template, shader, texture, 3d-model, scene, illustration, photo, icon-set, design-system, mockup, motion, token-set |
| `version` | Provider version or date seen, plus our adapted version label |
| `frameworks` | react, svelte, html, native, figma-only, none |
| `approved_usage` | Per product class: marketing, provider-sites, staff-app, patient-app, reference-only, forbidden; with the decision reference |
| `products` | Kiorly products that consume the adapted result |
| `dependencies` | Runtime or build dependencies the adaptation added (must be none for a third-party runtime unless an approved decision exists) |
| `a11y_status`, `perf_status`, `security_status` | `UNVERIFIED`, `FIXTURE_TESTED`, `MEASURED` or `REVIEWED`, each with an evidence pointer |
| `rtl_i18n_status` | Same ladder, covering Arabic RTL and fr, es |
| `licence_status` | `UNCHECKED`, `FOUNDER_APPROVED`, `RESTRICTED`; the public layer never states terms |
| `owner` | Agent or human responsible |
| `taken_on` | Download or generation date (UTC) |
| `allowance_note` | Private layer only: which allowance was used |
| `exp_id` | Link to the register row, if any |
| `status` | `CANDIDATE`, `TAKEN`, `ADAPTED`, `IN_USE`, `RETIRED` |

### 3.1 Proposed ROI columns (PROPOSED, W251; additive, none are required for existing rows)
Purpose: show whether each provider earns its allowance. Public layer holds counts and codes only; any figure that reveals an allowance, plan or price stays in the private layer. Estimates are labelled as estimates.
| Field | Meaning | Layer |
|---|---|---|
| `calls_read` | Count of R class calls spent on this asset or need | Public |
| `calls_take` | Count of D and G class calls (downloads, exports, generations, pulls) | Public |
| `downloads` | Number of files or packages actually taken | Public |
| `credits_used` | Credits or allowance units consumed (before and after in `allowance_note`) | Private only; public layer carries `credit_class` instead |
| `credit_class` | `none`, `low`, `medium`, `high` relative to the provider's period allowance | Public |
| `outputs_accepted` | Outputs that passed the checklist and reached `ADAPTED` or `IN_USE` | Public |
| `reuse_count` | Products or surfaces that consume the result after the first | Public |
| `outputs_rejected` | Count rejected | Public |
| `reject_reason` | Code: `a11y`, `rtl`, `perf`, `licence`, `security`, `brand`, `fit`, `quality`, `dependency`, `other`, with a one-line generic note | Public |
| `time_saved_min` | Estimated minutes saved against building from scratch, labelled `ESTIMATE` with the method; never a measured claim without a baseline | Public |
Roll-up per provider (counts, accepted ratio, reuse) is computed by the coordinator from the rows and kept in the private layer; it is the input to any renewal or plan discussion, which stays a founder decision.

## 4. Rules
**Dedupe (agents never take the same asset twice).**
1. Before any D or G class call (download, export, generation, render, template retrieval) search the registry by `source_platform` plus `source_ref`, then by `type` and a keyword. A hit with status `TAKEN` or later means: reuse the existing adapted result or the private scratch file; do not call the provider again.
2. A `CANDIDATE` row held by another agent means: ask via the mailbox; do not take it in parallel.
3. Take, then register in the same task. A taking call with no row is a defect; the next agent that finds one adds the row and notes it.
4. Generated assets (3D, images, `create`) get a row at the moment the job starts, with the prompt summary (synthetic wording only), so a retry reads the row first.
5. Re-take only for a new version and only with a recorded reason.

**Credit budget.** Section 6 of the selection standard. Each taking row records allowance before and after in the private layer.

**Public repo content.** Rows hold metadata only; adapted code written by us is ordinary repo code. A raw vendor file (ZIP, Figma, model, photo, shader source) is never committed to a public repo. Restricted third-party files stay private; the public row says so.

**Status changes** follow the evidence labels: BUILT, FIXTURE_TESTED, MEASURED, REVIEWED, UNVERIFIED. An asset is `IN_USE` only after the checklist (selection standard section 5) passes with an independent reviewer.

## 5. Rows
No rows yet. The first row is created by the first taking call under the directive (W233 made none). The private layer file exists with the header row of section 3 only.
