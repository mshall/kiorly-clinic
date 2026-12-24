# Founder technical steps (living register; public-safe, no secrets, no identifiers)

Created 26 Dec 2026 (W319). Any agent may append a row (own row only, never edit another agent's row; union on conflict). Companion of `FOUNDER_PENDING_DECISIONS.md`.

## Standing note: Global Founder Operating Directive (founder, 26 Dec 2026; binding for every agent)
1. **Do not ask the founder to re-approve routine operations already authorised:** implementation, testing, read-only research, design, component reuse, routine package releases, dependency updates, docs, CI optimisation, governed PR merges, governed TEST and LIVE deployments, routine infrastructure within approved permissions, agent coordination, requirement ownership, evidence and non-destructive improvements.
2. **Founder approval is needed only for genuinely NEW decisions:** additional spending, legal commitments, material regulatory decisions, a material change of IP exposure, new broad or privileged access, destructive or irreversible operations outside existing authorisation, changes to approved commercial strategy, a material architecture change, weakening a security or clinical gate, unauthorised real-money processing, public activation of launch-locked clinical capabilities. Do not add a decision row for a routine next step.
3. **Where a privileged human interaction is technically unavoidable, label it a TECHNICAL STEP, not a strategic approval,** and list it here with exact instructions or a pointer to the private exact-procedure file. A STRATEGIC item is a genuinely new decision of the kind in point 2.
4. **Deployment:** authorised products and components deploy to TEST and LIVE; TEST-only is not completion; deployment is not activation; all security, clinical, privacy, payment and country gates, flag restrictions and rollback stay (see `GLOBAL_AGENT_OPERATING_POLICY.md` section 13).
5. **Repos and IP:** public-by-default stays for repos safe to be public; PRIVATE_REQUIRED repos follow the private-repo plus Local CI strategy; never expose patent-sensitive inventions, proprietary clinical algorithms, confidential architecture, security-sensitive infrastructure detail, restricted paid assets, credentials or patient data; keep reusable public infrastructure where consumers need it; no history rewrite or evidence destruction.
6. **Shall Control Center belongs exclusively to its dedicated DeepSeek session** and is never assigned to Claude agents. Use maximum safe parallelism, structured handovers, lazy tool discovery and the six creative MCPs where relevant; do not interrupt unrelated work.
7. **Required reporting per decision:** founder decision, approval status, owner, execution status, dependencies, actual evidence, remaining blocker, and whether founder interaction is still technically required (yes/no). Approval alone never means implemented; verify current repository, CI, infrastructure and deployment state first and reconcile timestamps.

Rules for this file: never put credentials, MFA codes, account ids, ARNs, IPs, emails or findings here. The exact procedure lives in `/Users/shall/Documents/Peraonal/Work/_private-findings/` (mode 600) and is referenced by name only. Credentials and MFA codes are never typed in chat.

## Open technical steps (26 Dec 2026)
| Step | Decision row | Kind | What the founder does (summary) | Exact procedure | State |
|---|---|---|---|---|---|
| T-01 | D-AL (identity step of D-T) | TECHNICAL STEP | Create the TEST-account apply role once: one named principal, MFA within 15 minutes, 3600 s sessions, narrow TEST permissions, permission boundary, destructive actions denied, audit logging. Give the resulting role ARN to the coordinator (not in public text). Do it in the same admin session as T-02 | Private files in `_private-findings/d-t-apply-role/` (trust and policy) and the single consolidated procedure from W324 (file name to be recorded here when W324 pushes it) | OPEN: role not created (UNVERIFIED until the coordinator confirms the ARN) |
| T-02 | D-AF | TECHNICAL STEP | Apply the least-privilege TEST backup-restore role (read-only on the TEST backup prefix, MFA or approved equivalent, short-lived sessions, explicit named principal, no production backups, write-only host role untouched) after workspace PR 573 merges | W324 procedure (exact proposed principal and policy summary), file name to be recorded here | OPEN: PR 573 open, principal being identified |
| T-03 | D-AH | TECHNICAL STEP | Create the short-lived registry push identity for the Aesthetics image and the independent TEST and LIVE deploy identities (least privilege, no standing keys) | Procedure to be written by the Aesthetics session with W324, appended here | NOT YET WRITTEN |
| T-04 | D-AN (phase 1) | TECHNICAL STEP | Create the narrowly scoped commit-status credentials (per repo token, or a scoped GitHub App installation) and store them in the approved secure local store; nothing else. Phase 2 (separate merge identity) follows only after phase 1 is verified | W327 procedure (local CI credentials), file name to be recorded here | OPEN: procedure being prepared |
| T-05 | D-U | TECHNICAL STEP | Submit the scoped GitHub Support requests (visibility-change timestamps, access and clone evidence, fork information) from the account owner login if agents cannot submit them | W328 prepared request texts in private storage; recorded here by name | OPEN: requests being prepared |
| T-07 | D-AO | TECHNICAL STEP | Access to the 2019 Intel MacBook Pro to create an isolated OS user, enable the runner and allow measured qualification (only if W320 cannot do it remotely) | W320 procedure, file name to be recorded here | TO BE CONFIRMED by W320 |
| T-08 | D-AI | TECHNICAL STEP (conditional) | Only if the shared login lacks the scope to create the private workspace-sensitive repository | W325 will append exact steps if needed | NOT NEEDED so far |

## Later strategic items (NOT asked today; recorded so they are neither re-asked nor forgotten)
| Step | Decision row | Kind | Trigger |
|---|---|---|---|
| T-06 | D-U | STRATEGIC (new legal commitment and spend) | Engaging a patent attorney and any legal fee: only after the consolidated confidential evidence package and the attorney shortlist exist (W328) |
| T-09 | D-Y | STRATEGIC (commercial terms) | Approval of the final pricing presentation and the legal and tax wording, once the web agent prepares it |
| T-10 | D-AO | STRATEGIC (spend) | Any hardware purchase request: only with measured qualification evidence of the MacBook and an x86 versus ARM evaluation; a GitHub plan upgrade is not under consideration |
| T-11 | D-AB | STRATEGIC (spend) | A Cursor subscription renewal is a separate spending decision and is not needed to close D-AB |

## Existing steps tracked in their own rows (not duplicated)
- D-AG (provider-site host on TEST): the privileged applies and MFA-gated or LAUNCH_LOCKED items stay human-only, steps in the D-AG row.
- D-T (ECR apply): identity step is T-01; the decision itself is approved.
- G20 and MFA-gated or LAUNCH_LOCKED flags: founder-only, unchanged.

## Done steps
(none yet; move a row here with its evidence when a step is verified)
