# Founder decision register (living; last updated 2026-12-24 (D-12b row))

Statuses: Approved / Pending Approval / In Progress / Implemented / Verified / Closed / Blocked. Founder approval alone never means Implemented. A pending decision blocks only its dependent step. Source of the approved direction: `FOUNDER_DIRECTIVE_2026-12-23_D-B_to_D-H.md` (same folder).

| ID | Priority | Repos / products | Owner | Approval | Execution | Founder action needed | Evidence so far | Rollback |
|---|---|---|---|---|---|---|---|---|
| D-A no-copies ratchet (option B, 12 safeguards) | P0 | provider-services (+ audit all) | W42 (guard), DeepSeek (removal), W43 audit done | Approved 23 Dec | In Progress | none | mailbox 20261223T1330Z; audit report in `_private-findings` | revert guard PR, gate returns to red |
| D-B AWS SCP / Infra plan | P1 | kiorly-clinic #468, acct the legacy AWS account (id in private findings) | W44 (investigation) | Conditionally approved | In Progress (investigation) | Exact SCP change approval, only if one is needed; root intervention only for a specific operation | trust fix applied on TEST role tofu-plan; plan job reaches AWS then fails on allowed_account_ids | no SCP change applied |
| D-C Default flag policy | P1 | provider #61 + all products | W45 (verify) | Approved | In Progress (verification) | none | provider #61 merged | revert map from W18 |
| D-D Launch guards, 9 flags (#423) | P0 | clinic | W45 (matrix) | Deferred | Blocked until G01-G20 + G20 approval | G20 approval later | launch guard run 51310035075 NO_GO | n/a |
| D-E CI/CD cost and performance governance | P0 | all repos; Control Center separate | W46 (private repos + billing), W47 (platform CI + runners) | Approved | In Progress | Any billing or purchase only with founder approval | GitHub banner: 2,000 min used 100% | revert workflow PRs |
| D-F Release and dependency governance | P1 | vertical-framework, commerce-kernel, shared libs | W48 | Approved | In Progress | none | W39 provenance findings in AH-D2.md | corrected version, never overwrite |
| D-G W19 domain rules (4) | P1 | pricing, commerce, policy engines | W49 (design/ADR) | Approved | In Progress (design) | none | W19 findings | per-rule flag and additive migrations |
| D-12b Branch protection and auto-merge staged rollout (decision 12) | P1 | all public Kiorly repos except Clinic, provider-services, workspace, marketplace, control-center | W75 (pilot), W95 (stage 2 plan) | Approved (pilot); stage 2 awaits coordinator go | In Progress: pilot `kiorly-pay-contract` applied (MEASURED 24 Dec); stage 2 PLAN ready, nothing else applied | Decide if the admin bypass of force-push/delete (enforce_admins false) is acceptable, after proof (c) T1 | `_docs/governance/BRANCH_PROTECTION_STAGE2_PLAN_2026-12-24.md`: 11 of 12 candidates eligible, dry-run payload identical for 3; proof (c) UNVERIFIED until run | `apply.sh --rollback <saved file>` per repo; auto-merge off via API |
| D-H Legacy branding cleanup | P1 | all | purge session local_d7081542 | Approved | In Progress | Only if step E is destructive, a risky DNS cutover, new spend or weakens security | PR #464 | additive cutover, legacy kept |

## Added 2026-12-23 14:00Z
| ID | Priority | Repos | Owner | Approval | Execution | Founder action needed | Evidence so far | Rollback |
|---|---|---|---|---|---|---|---|---|
| D-E-BLOCKER GitHub Actions stalled account-wide | P0 | all | coordinator | n/a | Blocked | Read github.com/settings/billing (payment failed / spending limit?) or run `gh auth refresh -s user`; no agent changes billing | since ~13:25Z no job in progress in any repo, ~25 runs queued; last successes 13:02 to 13:25; Control Center runs showed 'recent account payments have failed or your spending limit needs to be increased' from ~06:00Z; githubstatus all operational | n/a |
| D-I Locked-flag defaults by declared environment (clinic #471) | P1 | clinic | W45 | Policy approved (D-C) | In Progress | none | PR #471 head 52ed6457, CI queued | revert PR |
| D-J Flags end state | P1 | all | W45 | Founder intent 23 Dec: ALL flags ON everywhere incl. live after readiness; MFA-gated stay human-only | In Progress (signed launch-state path in #471) | generate Ed25519 key pair, store private key as release secret, commit public key (human step) | #471 body has launch-day sequence | kill switch |
| D-K Retire account the legacy AWS account (id in private findings) | P2 | marketplace, account, workspace (stale refs) | W44, W63 (coordination), W144 (preparation) | Approved (retire; closure gated) 25 Dec 2026: retirement strategy and preparation approved; ACTUAL CLOSURE NOT AUTHORISED (future approval gate, see DEFERRED section reg-dk-closure) | In Progress (preparation; Cursor TEST role, agent-access status, reversible key deactivation, closure checklist) | none now; separate explicit approval only after the consolidated closure report | D-B report in _private-findings; Clinic #469, marketplace #488, Clinic #481/#482 MERGED; workspace #525 MERGED (2dad647d); account #126 OPEN, green, waits for W44 merge; agent-access NOT applied on TEST (W144 status doc `D-K_RETIREMENT_STATUS_2026-12-25.md`); key dependency check: none found; key deactivation prepared, human-run, not executed | Re-activate the deactivated key; no deletion without separate approval |
| D-L Control Center tests fail on Linux (226/253 main runs) | P1 | shall-control-center | DeepSeek dedicated Control Center session | Approved (superseded push-run cancellation on main, Control Center CI only) | Implemented / Verified 25 Dec 2026 (moved to section "Closed and verified" below; no founder action) | none | see section below | see section below |

## 2026-12-23 late: founder decided D-M, D-N, D-K, visibility, legacy-backend, SNS, Ed25519, governance, draft-PR CI. See FOUNDER_DECISIONS_2026-12-23_CI_SECURITY_IP_LAUNCH.md (binding register). Founder actions left: confirm SNS emails, final approval of per-repo history plans, account closure and any visibility change.

## 2026-12-23 evening (third founder message): see `FOUNDER_DECISIONS_2026-12-23_GOVERNANCE_SECURITY_INFRA.md` (binding register, supersedes rows below where they differ)
| Superseded row | Now |
|---|---|
| Branch protection / admin role "deferred to after launch" (memory 20 Dec) and merge-queue deferral | Branch protection and auto-merge are NO LONGER deferred: staged pilot, owner W75 (decision 12). Merge queue stays deferred |
| D-K Retire the legacy AWS account (Pending) | Do NOT close. W44 completes inventory and the final recommendation; no SCP change (decision 7) |
| D-K cursor-admin key (Pending) | Kept pending W44 correlation evidence; W63 builds least-privilege identities; no persistent admin keys (decision 1) |
| D-N erx-core | APPROVED: private S3, restricted OIDC, SHA-256, immutable versions; owner W59 (decision 4) |
| D-M history | No blanket rewrite; per-repo plans; owner W56 (decision 5) |
| Allemny (personal repos) | Private, MEASURED 23 Dec; key rotation not done (decision 6) |
| SNS confirmation | VERIFIED 23 Dec 2026 (TEST): founder independently verified inbox receipt of all three ids; SNS metrics published=delivered, 0 failed; no blanket spam bypass; DKIM separate; Alertmanager path not tested (decision 2) |

## 2026-12-23 night: AH-C2 Database Independence and Data Ownership
| ID | Priority | Repos | Owner | Approval | Execution | Founder action needed | Evidence so far | Rollback |
|---|---|---|---|---|---|---|---|---|
| AH-C2 three independent PostgreSQL databases (`kiorly_marketplace`, `kiorly_provider`, `kiorly_platform`), TEST only | P0, launch-blocking for G02 | provider-services, marketplace, platform, Clinic docs | DeepSeek (implementation); reviewer Claude | APPROVED 23 Dec (founder) | Assigned (mailbox 20261223T2230Z); no implementation evidence yet | none now; escalation BEFORE any destructive step (dropping the old shared database, deleting data) | none (assignment and verification plan only) | old shared database kept recoverable; rollback mechanism with post-cutover writes chosen at design review |

## Provider Sites decisions (founder, 24 Dec 2026) — APPROVED, binding
| Id | Decision | Status | Owner |
|---|---|---|---|
| PS-1 | Create `mshall/kiorly-provider-sites` (public, GitHub Free, no new paid infra); governance, secret scanning, licensing, naming and CI-speed policies apply; P0-P2 proceed in parallel with separation | Approved; repo CREATED with governance-only bootstrap commit (BUILT, evidence: repo exists, secret scanning + push protection enabled); CI pipeline PR in progress (W100) | Claude (W100) |
| PS-2 | Immutable published snapshots CONDITIONALLY approved: the 24 h stale window never overrides security/privacy/consent/suspension/domain ownership. Targets: content <= 60 s, security/consent revocation <= 10 s, no previous tenant content after domain reassignment, fail-closed; invalidate originals, derivatives, CDN and rendered content; no private data in snapshots; P4 production cutover needs evidence + security review | Approved; design in progress (W101); nothing measured yet (UNVERIFIED) | Claude (W101) |
| PS-3 | AH-C2 coordination: evaluate direct migration of the 12 site tables to their final logical DB (avoid double migration); confirm ownership incl. site-plans and ProviderSiteHandoff; independent credentials/migration history/runtime restrictions; shared physical instance acceptable; do not delay AH-C2 | Approved; plan in progress (W102); destination request to DeepSeek | Claude (W102) + DeepSeek |
| PS-4 | Migration safety gates before writer cutover: reconciliation, counts/integrity, shadow reads, concurrent writes, idempotency, tested rollback WITH post-cutover writes, no split-brain, verified backup/restore | Approved; gates written into W102 plan | Claude (W102) |
| PS-5 | Clinic and Nursing Marketplace backend dependencies are P0 product-independence gaps; start now; audit every other vertical (frontend, auth, booking, payment, notification) | Approved; W99 redirected to a signed direct Clinic availability port; W103 vertical audit | Claude (W99, W103) |
| PS-6 | Bidirectional failure isolation with automated drills and E2E evidence (Business vs Provider Sites vs Marketplace vs control plane; vertical vs vertical; booking vs page rendering; Growth optional) | Approved; drill plan in W103 | Claude (W103, W84) |
| PS-7 | Standalone commercial model: independent subscription SKU capability, entitlement contracts, feature controls, standalone onboarding compatibility; pricing and commercial activation DEFERRED | Approved (capability only); contract in W100 PR2 | Claude (W100) |
| PS-8 | P7 destructive operations (deleting old shared/production tables) NOT approved; separate explicit founder approval after migration, retention period, zero consumers, backup+restore drill, reconciliation and stable operation. Non-destructive extraction continues | Deferred - future approval gate (not requested until prerequisites met); moved 25 Dec 2026 per founder decision reg-ps-8, see section "DEFERRED / FUTURE APPROVAL GATES" at the end of this file | Founder |
| PS-9 | Coordination: Claude, DeepSeek, W78, W84, W86, AH-C2 owners without duplication; support all verticals incl. Physiotherapy; cloud portability (AWS, Huawei Cairo, future); no Growth/Aesthetics; no live customer data change; no unapproved cutover | Approved | Claude coordinator |

## 2026-12-24: provider-site media purge (V6-B06)
| Id | Priority | Repos | Owner | Approval | Execution | Founder decision needed | Evidence | Risk | Rollback |
|---|---|---|---|---|---|---|---|---|---|
| PS-B06-1 | P1 | provider-services, Clinic infra | W142 | Superseded by reg-ps-b06-1 (Approved with constraints 25 Dec 2026; row kept as history) | Code path only (no client bound) | Allow the provider service `cloudfront:CreateInvalidationForDistributionTenant` (privileged cloud write) for withdrawn dental images, or keep relying on cache expiry | provider-services #87, FIXTURE_TESTED | A withdrawn image could stay cached until expiry; no image serving URL exists yet | Remove the permission; purge jobs stay PENDING |

## 2026-12-25: reg-ps-b06-1 provider-site media purge, APPROVED WITH CONSTRAINTS (supersedes row PS-B06-1 above, which stays as history)
| Id | Priority | Repos / products | Owner | Approval | Execution | Founder action needed | Evidence so far | Rollback |
|---|---|---|---|---|---|---|---|---|
| reg-ps-b06-1 active CDN invalidation for withdrawn patient media | P1 while image serving is unavailable; **P0 RELEASE GATE before public patient media or before-and-after images are enabled** (gate recorded here: no such image is enabled until this row is Verified) | backend-components (shared purge capability), Clinic infra (OpenTofu role and worker), provider-services (consumer, PR 87 review), all products via the shared interface (Dental, Clinic, Nursing, Provider Sites, future Aesthetics) | W142 | Approved with constraints 25 Dec 2026: (1) least privilege, dedicated purge worker with isolated IAM role, only `cloudfront:CreateInvalidationForDistributionTenant` and `cloudfront:GetInvalidationForDistributionTenant`, resource-scoped; (2) targeted invalidation, no `/*` by default, controlled fallback only; (3) revoke origin access first, durable jobs, idempotency, retries, dead letter, audit, verify completion and retrieval before confirm, failure never restores content; (4) one shared cloud-neutral capability, AWS adapter now, Huawei stub later; (5) revocation enforcement target <= 10 s independent of CDN completion, measure and report limits, synthetic images only; (6) implementation and scoped TEST validation via the reviewed plan/apply process only, no production, no extra paid infra, no SCP change, no unexecuted plan reported as success | In Progress (design started 25 Dec; nothing built or applied yet, UNVERIFIED) | none now; a separate approval is needed for any production change or paid infrastructure | design `AH-PS-B06_MEDIA_PURGE_DESIGN_2026-12-25.md` (this folder); PR 87 review in `_private-findings` | remove the worker role and queue module (additive, `tofu destroy` of the module only); purge jobs stay PENDING; origin revocation stays on, so withdrawn media is never restored |

## DEFERRED / FUTURE APPROVAL GATES
Items here are NOT in the active founder action queue and must NOT be re-asked. Each is requested only when its prerequisites are all met and evidenced. Tools that build a "needs you" list must read only the active tables above, not this section.

| Id | Decision | Status | Founder action needed | Owner | Evidence / plan | Rollback |
|---|---|---|---|---|---|---|
| reg-ps-8 (= PS-8) | P7 destructive operations: deleting the old Provider Sites tables (14 tables in the shared database, `PROVIDER_SITES_DB_MIGRATION_PLAN_2026-12-24.md` section 7). Founder decision 25 Dec 2026: stays NOT APPROVED by design. All non-destructive extraction, migration, verification and independent deployment work continues without waiting | Deferred - future approval gate (not requested until prerequisites met) | none now. Not asked again until the prerequisites below are met and the full evidence package is presented; then a SEPARATE explicit founder approval is requested | Claude coordinator (evidence package); W102 plan owner for the checklist | Prerequisite checklist below; recovery plan `PROVIDER_SITES_P7_RECOVERY_PLAN_2026-12-25.md` (PLANNED, UNVERIFIED, nothing executed) | The old tables are never dropped, truncated or renamed before approval; they stay fenced (read-only) and kept; reverse capture keeps them current |
| reg-dk-closure (= D-K closure) | Close the legacy AWS account (member of the Organization). Founder decision 25 Dec 2026: strategic retirement APPROVED; ACTUAL CLOSURE NOT AUTHORISED. Key deactivation (reversible) is a preparation step, deletion is separate | FUTURE APPROVAL GATE (not in the active queue; do not re-ask) | none now; separate explicit approval only after the consolidated closure report and the prerequisites below | W144 (coordinating), W44, W63 | `D-K_RETIREMENT_STATUS_2026-12-25.md`; private report `w144-D-K-closure-report-2026-12-25.md` | Reopen within 90 days (Organizations); key: set Active again |

### reg-ps-8 prerequisites (all must be true before the approval request is made)
- [ ] Completed and verified migration
- [ ] Full data reconciliation
- [ ] Zero remaining consumers
- [ ] Old tables in read-only mode
- [ ] Minimum 30 days of verified stable operation
- [ ] Verified encrypted backup
- [ ] Successful restore drill
- [ ] Tested recovery and rollback procedures
- [ ] No unresolved migration integrity issues
- [ ] Explicit inventory of all proposed deletions

When all are met: present the complete evidence and request SEPARATE explicit founder approval. The migration plan section 7 proposals (90-day retention, 12-month cold dump) are stricter than the 30-day minimum and remain the working target; the founder may confirm them at that time.

**No automatic deletion under any circumstances.** No script, workflow, migration, job or agent may drop, truncate, rename or delete these tables (or their fence objects: change log, triggers, drill leftovers) without the recorded founder approval of this gate. Any such tooling must refuse to run without that recorded approval reference.

Recovery plan: `PROVIDER_SITES_P7_RECOVERY_PLAN_2026-12-25.md` (registered 25 Dec 2026; PLANNED / UNVERIFIED).

### reg-dk-closure prerequisites (all must be true before the approval request is made)
- [ ] Agent-access applied on TEST by an approved human change, agents verified on short-lived roles
- [ ] Legacy admin key Inactive for at least 7 quiet days, no unexplained use, no broken dependency
- [ ] Remaining repo references repointed or marked historic (account #126, lab, pharmacy, bootstrap decision)
- [ ] 14 restricted regions reviewed by a principal outside the SCP (or console Tag Editor), recorded
- [ ] Domains, Marketplace subscriptions, Reserved Instances and Savings Plans, trails, root email, billing and credits confirmed by console
- [ ] CloudTrail and evidence exported before closure
- [ ] Separate explicit founder approval (no SCP change is part of it)

Key deletion is also separate and never automatic.

## Closed and verified (not founder actions; not in the needs-you queue)
| Id | Approval | Execution | Founder action needed | Owner | Evidence | Rollback |
|---|---|---|---|---|---|---|
| D-L Control Center tests fail on Linux, push-run cancellation on main | Approved (superseded push-run cancellation on main for Control Center CI only) | Implemented / Verified, independently confirmed by the coordinator 25 Dec 2026 | none | DeepSeek dedicated Control Center session | `shall-control-center` PR #6 MERGED (squash `462b253c`, 23 Dec 16:46Z, "complete GitHub Actions remediation"); full Linux CI runs 51407493844 (push main, sha `1f11c96e`: classify-changes, secret-scan, test all success) and 51405102872 (push main, sha `ec9bbc61`) both success; current main `1f11c96e` | Disable main push cancellation in Control Center `ci.yml` concurrency while preserving PR cancellation and release isolation |

Scope rules for D-L: NO Kiorly agent duplicates or touches this remediation; NO change to any Kiorly repo CI cancellation policy.

History note (W46, kept, not deleted): the W46 finding "226/253 main runs failing on Linux" (original D-L evidence "W46 report") was **superseded by PR #6, verified 25 Dec 2026**. The earlier row text ("Pending / Not started / Assign an owner; approve push-run cancel on main there") is obsolete.

## Added 2026-12-24 (coordinator; every decision I ask the founder in chat is also a row here, so the Kiorly progress plugin shows it)
| ID | Priority | Repos / products | Owner | Approval | Execution | Founder action needed | Evidence so far | Rollback |
|---|---|---|---|---|---|---|---|---|
| D-O G01 contributor rows with no reachable session | P1 | kiorly-clinic (launch gate G01 traceability) | W188 (ledger), coordinator (successors W190 to W194) | Approved 24 Dec 2026: option B, a named successor session for each of the 5 rows | In Progress: each successor acknowledges for itself; nobody is acknowledged on anyone's behalf | none | `_docs/agent-knowledge/w188.md` (counts only), mailbox `20261224T0915Z-claude-w188-to-all-REQUEST-g01-contributor-acks.md`; detail in `_private-findings` | a successor row can be reverted to NOT acknowledged in the private receipt ledger |
| D-P Release/rollback matrix cases A to H (V20.2 section 14) | P2 | kiorly-clinic (G13) | W195 (re-letter), W185 (built), DeepSeek (independent reviewer) | Approved 24 Dec 2026: the founder sent the original V20.2 section 14 text; cases are A Marketplace upgrade with Provider unchanged, B Provider upgrade with Marketplace unchanged, C Marketplace rollback alone, D Provider rollback alone, E shared-package upgrade in one consumer while another stays on a supported previous version, F Business product upgrade while Marketplace is unavailable, G backward-compatible database change with older supported app versions, H recovery from a failed deployment without customer data loss | Implemented (tooling): matrix re-lettered A-H with the seven verification points, merged in Clinic PR 543 (c0cb4d14); blockers B7 (workspace 561), R-G1 (provider-services 110) and S0-STOP (workspace 562) merged. NOT verified: every case stays UNVERIFIED and G13 BLOCKED until a real TEST window runs the cases with independent review | none | `_docs/release-rollback/RELEASE_ROLLBACK_MATRIX_A-H.md` (PR 537) | revert the data file |
| D-Q Aesthetics Sprint 01 (parallel, 20 h window) | P1 | new Aesthetics repos only if each is justified and the founder OKs its creation | Aesthetics lead session (dedicated), Master Session governs | Approved 24 Dec 2026 (hold lifted for this sprint only) | In Progress: session created, knowledge package v1 delivered, complete master prompt pending from the founder; the 20 h window starts when it is received | The complete Aesthetics master prompt; any new repository still needs the founder OK | `_docs/aesthetics-sprint-01/KNOWLEDGE_PACKAGE_v1.md`, `_docs/architecture-hardening/AESTHETICS_HOLD.md` | reinstate the hold file text; nothing deploys |
| D-R New repository `kiorly-aesthetics` (Aesthetics Sprint 01) | P1 | new GitHub repo `mshall/kiorly-aesthetics` | Aesthetics lead session, Master Session | Approved 24 Dec 2026, corrected same day: founder chose PUBLIC (option B), standing rule "Kiorly repos stay public unless he says otherwise; do not ask again" | In Progress: lead creates the PUBLIC repo and pushes its local bootstrap | none | founder messages 24 Dec 2026 | delete the repo (nothing deployed) |
| D-S Aesthetics repo visibility versus IP exposure (new fact, 25 Dec 2026) | P0 | `mshall/kiorly-aesthetics` | Founder; Aesthetics lead and Master Session execute | Pending Approval | Not started | none | The Aesthetics lead reports the repo is PUBLIC and published code is visible; it froze all pushes (local commit not pushed) and runs an IP-exposure check; the published CI is red (a gitleaks false positive and 18 duplicate functions) with fixes local only. Your standing rule (public by default, do not re-ask) stays in force; this row exists only because a new risk appeared. Option A: keep public, finish the exposure check, decide per finding. Option B: switch to private now to stop any new exposure (does not remove what was already published; may block GitHub-hosted CI on a Free account). Master Session recommendation: A unless the exposure check reports an actual unpublished invention in the public tree, then B immediately. | patent exposure cannot be undone once published | rollback: visibility can be switched back |
