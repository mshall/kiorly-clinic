# Agents

<!-- kiorly-handoff:begin -->
## Kiorly: read the Clinic handoff first
- Start with **`_docs/LLM_HANDOFF.md` in this repo** (Kiorly Clinic checkout). Kiorly-only scope revision: `_docs/final-product-maturity-2026-12-08/KIORLY_ONLY_UPDATE_REVISION_2026-12-12.md`. Full platform registries / handbook still live in workspace `mshall/kiorly-workspace` (`platform/traceability/`, `_docs/handbook/`, `_docs/founder-approvals/DECISIONS.json`) when you need them.
- **Active scope (12 Dec 2026):** Kiorly products only (Clinic+Nurse, Pharmacy, Lab, Dental, Radiology, staff app + shared libs). Kiorly marketplace / patient OS / platform Surgical Care are out of the active programme track.
- This repo: Kiorly Clinic (+ Nurse). The Clinic LIVE deploy is the manual `Deploy to AWS` workflow (workflow_dispatch only) behind the launch guard; the launch guard still refuses LIVE targets until the coordinator authorises the governed guard change (never edit or bypass it yourself). Docs pushes and code squash titles keep `[skip ci]` per the coordinator merge rules (the token skips CI, it is not a deploy ban). Prefer GitHub Actions for CI. Test: `npm run typecheck`, `npm run test:unit`, `npm run test:integration -w apps/api` (private DB and ports).
- Rules: deploy every completed capability to TEST then LIVE per the final founder deployment directive (25 Dec 2026): `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` section 13 (four separate statuses; routine LIVE needs no further founder approval; safeguards, launch guard, G01-G20, G20 and MFA-gated/LAUNCH_LOCKED flags unchanged and founder-only; the coordinator grants shared deploy windows), no real credentials or PHI, providers stay mock, never touch Dr Ahmed's live data, additive migrations, evidence labels only (BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED...), fetch and rebase before pushing, never force-push.
<!-- kiorly-handoff:end -->

## Multi-agent rule (mandatory)
- Mailbox events (founder rule 22 Dec 2026, no polling): after pushing a mailbox file run `scripts/mailbox-notify.sh <file>` (comment on `kiorly-clinic#795`; `#418` hit the 2500-comment cap and is read-only history); subscribe to that issue and run `scripts/mailbox-watch.sh <you> --once` at task start. Details: `_docs/agent-mailbox/README.md` section 3a.
- Before any work, read `_docs/agent-mailbox/README.md` and `_docs/LLM_HANDOFF.md` section 0b: claim your paths, use your own worktree and migration prefix, talk to other agents through the mailbox (and PR comments), never overwrite or force-push, one deploy at a time.

## Global agent operating policy (founder, 24 Dec 2026; binding for every agent and LLM)
- Context management, checkpoints, recovery, protected instructions, memory layers and handoffs: `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` (version 1.0). Read it at task start; write a checkpoint before any compression, reset, replacement or handoff; never claim another agent adopted it without evidence.
- Research and IP governance (founder directive, 25 Dec 2026; permanent): permanent agent rule for possibly original technical work, IP class names, claim classifications, internal invention gates and claim policy are in section 12 of the same file (v1.2); record such work confidentially in restricted private storage only, never in a repo, issue, PR, CI log or report.

## Specialist review policy (founder, 24 Dec 2026; ongoing governance rule)
- Healthcare, financial and legal engineering requirements, plugin-use rules (advisory only, never a runtime or CI dependency, no real data to connectors) and the planned cross-product audit: `_docs/governance/SPECIALIST_REVIEW_POLICY.md`. Agents without the plugins follow its checklists and never claim plugin access.

## UI/UX design tool (founder directive, 24 Dec 2026)
- UberDesigner (claude.ai connector) is the preferred source of design references for new screens, responsive and mobile layouts and on-brand restyling, where it adds measurable value. The Kiorly Design System (`kiorly-ui-components`) stays the single source of truth; never replace production components with generated or template output. Never send patient data, PHI, credentials or production records; never use its hosting or upload tools. Full standard, acceptance gate (WCAG 2.2 AA, Arabic RTL, i18n, responsive, review) and evidence: `_docs/governance/UBERDESIGNER_UI_UX_STANDARD.md`. Agents without the connector (for example DeepSeek) receive design specs via the repo and mailbox; never claim access you did not verify in your own session.
- **Six creative MCPs are mandatory considerations for any design work (founder strict order, 25 Dec 2026):** UI8, Spline, HorizonX, 21st.dev, UberDesigner and Forge by UI8; selection, rules and pipeline are in `_docs/governance/CREATIVE_TOOLING_SELECTION.md` (v1.1, link only), and every report carries a `[creative-tools]` line (order: `_docs/agent-mailbox/20261225T1300Z-claude-coordinator-to-all-ORDER-six-creative-mcps.md`).
- **Global Experience Standard (founder directive, 24 Dec 2026, draft until the coordinator adopts it):** one ecosystem, one brand, one design language, independent product experiences on a single design system (`kiorly-ui-components`). Ownership, per-screen requirements (accessibility with manual review, ar/en/fr/es and RTL with clinical left/right and imaging never mirrored, measured performance budgets, clinical human factors, AI pattern labels), the proportionality rule (trivial UI changes only reuse existing components), review rules and the status ladder: `_docs/governance/KIORLY_GLOBAL_EXPERIENCE_STANDARD.md`; register: `_docs/experience/EXPERIENCE_COORDINATION_REGISTER.md`. Other repos link to it and never copy it. It adds no launch gate and no CI check.

## Shared repos and worktrees (all agents)
- Every agent works on the same canonical repos (Clinic here, marketplace in `kiorly-v2/kiorly-marketplace`, product repos under `mshall`). Do not clone or copy a repo to make your own.
- Never edit the shared main checkout. Work in a git worktree of the same repo, created from `origin/main` with `git worktree add`.
- Worktree location: ONE root outside every repo: `/Users/shall/Documents/Peraonal/Work/_worktrees/<repo>/<agent>-<task>`. Never create `.wt-*`, `_wt` or similar folders inside a repo root, `/tmp` or the home folder. Branch name: `<agent>/<task>`.
- Before creating one, run `git worktree list` and reuse a worktree for the same task. When your work is finished (PR merged or abandoned) you MUST delete your own worktree: `git worktree remove <path>` then `git worktree prune`, and delete your merged branch. A finished agent that leaves a worktree behind has not finished. Never remove another agent's worktree.
- Hygiene standing rule (founder order, 27 Dec 2026; every agent including future and local free-model agents): `_docs/agent-mailbox/20261227T2350Z-claude-coordinator-to-all-STANDING-RULE-worktree-and-disk-hygiene.md`. Summary only; the file is canonical.
- Remove your own finished worktree in the same turn as the merge or abandonment (only when `git status --short` is empty and the branch is pushed); never another agent's.
- End every DONE report with `worktrees removed: N, kept: M (reason)`.
- Disk floor 150 GiB free (target 250): check `df -g /` before any install or large build; below the floor stop heavy work and clean your own artefacts.
- Remove the caches, model files, node_modules and scratch databases your task created when it ends, unless an open PR needs them.
- Coordination (claims table, mailbox, one deploy at a time, no overwrite or force-push): `_docs/LLM_HANDOFF.md` section 0b and `_docs/agent-mailbox/`.

### Conflict and alignment rule (founder rule, 18 Dec 2026; binding for every agent and LLM)
- Prevent: claim paths first, own worktree under `_worktrees/<repo>/<agent>-<task>`, own migration prefix, one deploy at a time.
- On a conflict: stop editing that file; never force-push, never take a whole file with `--theirs/--ours`, never delete the other side's work. Read the other agent's PR and the mailbox to understand their intent.
- Generated files (OpenAPI export, route/naming inventories, flag catalogue, lockfiles, Prisma client): never hand-merge; merge origin/main, then regenerate with the repo script.
- Shared hand-written files (`app.module.ts`, `schema.prisma`, registries, docs): keep both sides (union), no duplicate imports/models, then typecheck, prisma validate, naming gate, route-classification lint and unit tests for both sides; push a normal merge commit.
- A file you do not own: keep their version, put your change in a new additive file or hook, send a CONFLICT message naming file, PR and need.
- A semantic or naming conflict: mailbox REQUEST to the owner with a deadline (default 4 hours); no answer means the safest additive, reversible option on your own branch, recorded. Unresolved after one honest attempt: escalate to the coordinator (SendMessage or mailbox type CONFLICT with branch, SHAs, files, both intents, proposed resolution); product decisions go to the founder.
- Merge queue: the coordinator sets the order and merges (Clinic with `[skip ci]` in the squash title). After each merge the next PR merges origin/main again, regenerates, and reports CLEAN.
- Keep aligned after EVERY completed task: update STATUS_BLOCK v1 and your claims row, send a mailbox FYI (PR/SHA/run id, what others must do), then re-read the mailbox and `git log origin/main` before the next task. Evidence labels only.
- Never, even to resolve a conflict: weaken CI/naming/flag/MFA gates, add naming exceptions, add a name containing the old brand word, put secrets or findings in repos, touch Dr Ahmed's live data, or enable MFA-gated or LAUNCH_LOCKED flags without the founder's gate.
- If interrupted (window limit, crash): write a resumable log line (branch, SHA, next command) in your PROGRESS file; on resume verify repo, branch, revision and diff first.

### CI speed rule (founder rule, 20 Dec 2026; binding for every agent, LLM and new repo)
- Every Kiorly repo (and every NEW repo from its first commit) runs the fast pipeline: dependency/prisma/browser/build caching with correct keys, one shared setup (composite action), build once and reuse the artifact, change detection so unaffected jobs are skipped on PRs (main, release and deploy paths always run the full suite), timing-balanced test shards, same-PR-only cancellation of superseded runs, cheap checks first.
- Constraints that never change: GitHub Free personal account, zero incremental spend (no paid or larger runners, no organisation, no visibility change for minutes); no gate weakening (no removed or skipped required check, no lowered thresholds, no allowlist inflation, no artificial green); required check names and the `ci-required` aggregate semantics stay (skipped because unaffected = pass, skipped because broken = fail); never cancel a deploy-relevant main run beyond the existing drain logic.
- Where: the reusable workflow/composite library and the repo template live in `mshall/kiorly-workspace` (branch `ci/reusable-library`, then main) with `ci-template/` from the marketplace pilot. Adopt them with a small PR per repo; new repos start from the template folder (do not create GitHub repos without the founder's OK).
- Before pushing CI-affecting changes: measure before/after from real runs, label estimates as estimates, claim the workflow paths in the claims table.

### Response format rule (founder rule, 20 Dec 2026; binding for every agent and LLM)
- Structured answers (status, progress, task lists, comparisons, plans, decisions) are shown as a clean visual layout: metric cards, one sectioned table (Done / In progress / Remaining / Needs a decision), numbered rows, status pills; markdown-only clients use a headed table with bold status labels. One short sentence before, at most one short paragraph after. Evidence labels, never unmeasured percentages; failures shown with name and reason.
- Arabic mixed with English must stay readable: reply in the user's language, short lines, one idea per line, English terms/files/SHAs/PR numbers/flags/commands in `code` spans, never start or end an Arabic sentence with an English token or number, numbers and labels in separate cells, `dir="rtl"` in HTML.
- Full prompt text: `_docs/agent-mailbox/20261220T1900Z-claude-coordinator-to-all-STANDING-RULE-response-format.md`.
- Decision tables are shown as decision cards (founder, 26 Dec 2026; one card per decision with status pill, ليه / الاختيارات / توصيتي / بيعطّل, copy buttons, RTL; code-block fallback): `_docs/agent-mailbox/20261227T0130Z-claude-coordinator-to-all-STANDING-RULE-decision-cards-format.md`, template `_docs/templates/DECISION_CARDS_TEMPLATE.html`.

### Shared components rule (founder rule, 20 Dec 2026; binding for every agent and LLM)
- Anything needed in more than one place is written ONCE and consumed by pinned version or SHA: UI in `mshall/kiorly-ui-components`, backend in `mshall/kiorly-backend-components`. Licensed marketing effects stay in the private `kiorly-premium-components` and build on the published UI tokens. Contracts stay in `kiorly-contracts`.
- Before writing a component, hook, service, util or test helper in a product repo: search both component repos and the other Kiorly repos. Exists: reuse. Should exist: add it there (additive, extension points, semver), then consume it. Never copy, never keep a generated copy as a target state.
- Extensibility: a product that needs more flexibility extends through a documented extension point (variants, slots, options, hooks); it never forks. Breaking change = major version plus migration note in the mailbox.
- Public repos: no secrets, no real data, no licensed third-party assets.

### Founder decision governance (founder policy, 23 Dec 2026; permanent, binding for every agent)
- Canonical text: `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` in `mshall/kiorly-clinic` (register: `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`).
- Decide routine reversible engineering choices yourself inside approved architecture, quality, security and financial policy; do not escalate them.
- Founder approval is mandatory for: material security policy changes, privileged infrastructure access changes, new financial commitments, production launch authorization, material commercial strategy changes, regulatory or clinical risk acceptance, irreversible infrastructure or data deletion, material weakening of quality or security controls.
- A pending decision blocks only its dependent workstream; independent work continues.
- Track decisions in the register (id, priority, repos, owner, approval status, execution status, dependencies, evidence, risk, rollback). Statuses: Approved, Pending Approval, In Progress, Implemented, Verified, Closed, Blocked. Approval alone never means implemented; closing needs measurable evidence and independent verification.
- Never expose root credentials, MFA codes or unrestricted admin sessions to agents.

## Document Capture SDK (founder P0, 24 Dec 2026)
- Any paper-document capture (camera, scanner, picker, crop) uses the shared Kiorly Document Capture SDK; never add a new one. Clinical originals, DICOM, wound/dermatology/dental/aesthetics photographs and calibrated 3D inputs are never transformed. Canonical standard, inventory, tracker: `_docs/document-capture/README.md`.

## Universal Experience Framework (KUXF, founder P0, 24 Dec 2026)
- Before building barcode/QR, biometrics, offline, sync, media, forms, printing, deep links, sharing, consent, voice, search, accessibility, clipboard, wallet, notification actions, NFC, widgets, devices, queue or handoff, check `_docs/kuxf/CAPABILITY_REGISTRY.md` and reuse; add capabilities as independently versioned shared components, never a copy. Index, ownership, tracker, platform facts: `_docs/kuxf/README.md`.

## Founder directive of 26 Dec 2026 (unified decisions, delegation; link-only)
- Who decides what and the escalation format: `_docs/governance/FOUNDER_DECISION_DELEGATION_MATRIX.md`; register vocabulary: `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` section 9; evidence ladder and operating rules (approval is not completion, dependency-aware parallelism without CI saturation, audit existing capabilities before creating modules, packages, services or repositories, do not touch the Aesthetics track or Shall Control Center): `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` section 14; deliverables map: `_docs/governance/FOUNDER_DIRECTIVE_2026-12-26_DELIVERABLES.md`.

## Pre-launch evidence-based gates (founder steer, 26 Dec 2026; link-only)
- Kiorly is pre-launch: no calendar waits (7/14/30-day observation, soak, cooldown, stabilization, TEST-to-LIVE delay) in any plan, gate, workflow or script; each gate states a measurable criterion with a numeric threshold, simulated time is labelled SIMULATED, genuine legal/retention/external durations are documented. Canonical text: `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` section 15; audit and hit table: `_docs/governance/PRELAUNCH_EVIDENCE_GATES_AUDIT_2026-12-26.md`. Safeguards, MFA, clinical/financial/legal gates, G01-G20 and the local-only restriction on the private product (see the private register) are unchanged.

## Decision classification A-G (founder directive, 26 Dec 2026; link-only)
- Every register row is classified A to G (`_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` section 10; `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` section 16; register column in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`). Only D (founder authentication), E (new financial commitment), F (professional validation) and G (strategic or irreversible exception) reach the founder; execute A, B and C yourself when prerequisites pass. Consolidated register plus the minimal founder list: `_docs/governance/FOUNDER_DECISION_RESOLUTION_2026-12-26.md`. A private-repo push is not an environment deployment.

## 1. What this is
