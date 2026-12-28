# Founder decision resolution, 26 Dec 2026 (W562)

Source: the founder's resolution directive of 26 Dec 2026 (21 pending items, classification A to G). Canonical register: `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md` (now carries the `Class (A-G, W562)` column). Rules: `FOUNDER_DECISION_GOVERNANCE.md` section 10, `GLOBAL_AGENT_OPERATING_POLICY.md` section 16. This file is docs only: W562 executed, applied, deleted and deployed nothing.

Evidence labels: **MEASURED** = read by W562 on 26 Dec 2026 with read-only `gh`, `aws` describe or list, `git`, `ollama list`; **REGISTER** = taken from the register or a knowledge file and not re-read by W562; **UNVERIFIED** = not checked. Classes: A ENGINEERING_AUTONOMOUS, B PREVIOUSLY_APPROVED, C CONDITIONALLY_APPROVED, D FOUNDER_AUTHENTICATION_REQUIRED, E NEW_FINANCIAL_COMMITMENT, F PROFESSIONAL_VALIDATION_REQUIRED, G MATERIAL_STRATEGIC_OR_IRREVERSIBLE_EXCEPTION. Only D, E, F, G reach the founder.

## Part 1. Stale rows fixed by W562 (verified first)

| Row | What was stale | Evidence used | Result |
|---|---|---|---|
| D-T | Said execution blocked on identity, ONE founder action | MEASURED: workspace PR 566 MERGED 24 Dec 2026 17:36Z (`d2b67cd2`); ECR repositories `kx-test/provider` and `kx-test/release` exist (mutable tags, scan on push); lifecycle policy on `kx-test/provider` (untagged 7 days, newest 30); `kx-test/release` holds 48 images; roles `kiorly-test-tofu-apply` and `kiorly-test-backup-restore-read` exist. REGISTER: W405 apply 9 add, 4 change, 0 destroy; W444 independent verification | Founder record CLOSED (no founder action). Register status stays NOT Verified; engineering closure items split into D-T-CLOSURE-1 (class A) |
| D-E-BLOCKER | Said Actions stalled account-wide, blocked | MEASURED: 0 queued and 0 in progress runs in clinic, workspace, marketplace, provider-services, ui-components, migration-hub; newest runs success in the first five (25 Dec 2026 UTC); migration-hub has no run after 24 Dec 16:46Z | CLOSED (recovered) |
| D-AH | Said TEST then LIVE deploy approved, T-03 later | Founder correction. MEASURED: repository PRIVATE, Actions disabled, no `kx-test/private product` ECR repository, TEST push role exists unused | Corrected: a private push is not an environment deployment; NO TEST or LIVE until the complete product is ready and the founder lifts the hold; T-03 and the W324 steps are not to be run |
| D-W | Not started, push freeze | Founder directive. MEASURED: PRIVATE, Actions disabled | Private pushes allowed after IP containment and G1; public destination, visibility change and deployment stay founder-only |
| Pay R076 and R082 section heading | Said both rows Pending Approval, nothing decided | The rows and the W477 decision block already say APPROVED_WITH_CONDITIONS | Heading corrected; rows stay APPROVED_WITH_CONDITIONS |
| KUXF-OFFLINE-CASH-1 | Pending Approval, interim coordinator ruling | Founder directive | APPROVED: CASH_RECEIVED only, no offline electronic payment (KUXF "category D" is not governance class D) |
| KUXF-WALLET-ACCOUNTS-1 | PENDING_FINANCE without nuance | Founder directive | Technical preparation approved; PENDING_FINANCE only for a NEW paid account or certificate (class E, not asked) |
| D-FIN legal and accounting validation | Read as blocking all work | Founder directive | Technical work continues; only operations needing a missing legal or accounting value stay commercially inactive |
| D-AE | Second approver unspecified | Founder directive | Second approver must be a genuinely authorised human, never simulated; if none, report the blocker |
| D-KRIP-BRANDING-1 | none | Founder directive | Unchanged (class only) |

Numbering note: the directive refers to temporary TEST roles "T-06 to T-12". In the register T-06 is the patent-attorney step and T-07 to T-12 are other steps, so that mapping is UNVERIFIED; the roles are tracked by name in TEMP-TEST-ROLES-CLEANUP-1.

## Part 2. Consolidated register

Columns: decision, class, final authorization status, execution status, owner, actual evidence, remaining blocker, founder action genuinely required.

### Governance, CI, infrastructure

| Decision | Class | Authorization | Execution | Owner | Evidence | Remaining blocker | Founder action |
|---|---|---|---|---|---|---|---|
| D-A no-copies ratchet | B | Approved 23 Dec | In Progress | W42, DeepSeek | REGISTER | engineering | no |
| D-B AWS SCP / infra plan | C | Conditionally approved | In Progress (investigation) | W44 | REGISTER: no SCP change applied | exact SCP change only if one is ever needed (G) | no |
| D-C default flag policy | B | Approved | In Progress (verification) | W45 | REGISTER | engineering | no |
| D-D launch guards, 9 flags | G | Deferred | Blocked until G01-G20 and G20 | W45 | REGISTER | launch authorisation, founder-only, unchanged | no (not asked now) |
| D-E CI/CD cost governance | B | Approved | In Progress | W46 | REGISTER | a billing change would be E | no |
| D-E-BLOCKER | A | n/a | CLOSED 26 Dec 2026 | coordinator | MEASURED (Part 1) | none | no |
| D-F release and dependency governance | B | Approved | In Progress | W48 | REGISTER | engineering | no |
| D-G W19 domain rules | B | Approved | In Progress (design) | W49 | REGISTER | engineering | no |
| D-12b branch protection staged rollout | C | Approved (pilot) | pilot applied (REGISTER, MEASURED 24 Dec by W75), stage 2 plan ready | W75, W95 | REGISTER | admin-bypass acceptance (G) only after proof (c), which is UNVERIFIED | no (not asked now) |
| D-H legacy branding cleanup | C | Approved | In Progress | purge session | REGISTER | a destructive step would be G | no |
| D-I locked-flag defaults | B | Policy approved | In Progress | W45 | REGISTER | engineering | no |
| D-J flags end state, Ed25519 launch key | D | Founder intent 23 Dec | In Progress | W45 | REGISTER: no launch before G01-G20 | key generation is a launch-time human step | no (not asked now) |
| D-K retire legacy AWS account | C | Retirement approved, closure not authorised | preparation | W44, W63, W144 | REGISTER | closure approval (G) only after the closure report | no (not asked now) |
| D-L Control Center Linux tests | B | Approved | Implemented / Verified 25 Dec | DeepSeek | REGISTER | none | no |
| AH-C2 three databases | B | APPROVED 23 Dec | switch executed on TEST (W558, mailbox 25 Dec) | DeepSeek, W558 | REGISTER | a destructive step would be G | no |
| D-AP G02 Option B (immutable migrations) | B | Approved 24 Dec | In Progress | W344 | REGISTER | MFA-gated flags human-only | no |
| D-AF read-only restore role | B | Approved 26 Dec | role CREATED (W395) | W324, W395 | REGISTER; MEASURED role exists | none for the role | no |
| D-AL apply role | B | Approved 26 Dec | role CREATED (W395) | W324, W395 | REGISTER; MEASURED role exists | none | no |
| D-T TEST apply | B | Approved 26 Dec | Applied on TEST, NOT Verified | W405, W444 | MEASURED (Part 1) | closure items in D-T-CLOSURE-1 | no |
| D-T-CLOSURE-1 (new) | A | covered by D-T | open items listed in the register | coordinator assigns | REGISTER W444 | engineering | no |
| D-AG provider-site host on TEST | B | Approved 25 Dec (TEST and LIVE) | In Progress, prepared | founder for privileged apply, agents | REGISTER | privileged apply is part of the one MFA session | yes, inside FOUNDER-MFA-SESSION-1 |
| D-AN local CI credentials (T-04) | B | Approved 26 Dec | In Progress; T-04 not created | W327 | REGISTER | founder creates the scoped GitHub status credential | yes (D) |
| D-AO local CI worker hardware (T-07) | B | Approved 26 Dec | In Progress | W320 | REGISTER | access to the 2019 MacBook unless W320 confirms remote access | yes (D), possibly |
| D-AI, D-AJ, D-AK, D-AM | B | Approved 26 Dec | Implemented or In Progress per register | W325, W326, W327, W321 | REGISTER | none | no |
| CI-12C selective PR CI | C | APPROVED_WITH_CONDITIONS | Implemented; Phase C proof In Progress | coordinator | REGISTER; its calendar wait is replaced by section 15 of the policy (audit W548) | measured proof | no |
| D-KRIP-BRANDING-1 and -2 | B | Approved 25 Dec | Implemented, not Verified | coordinator | REGISTER | independent verification | no |
| D-KRIP-ACTION-1 | B | Approved | Implemented (not Verified); founder secrets set | founder, W524 | REGISTER | independent verification | no |
| D-S, D-U, D-V (private product IP containment) | B | Approved | Implemented or In Progress per register | private product session, W328 | REGISTER | T-05 and T-12 account steps; attorney engagement is E and F and not asked | yes for T-05, T-12 (D) |
| D-W | B | Approved 25 Dec | private pushes allowed after IP and G1 | private product lead | MEASURED PRIVATE, Actions disabled | public destination, visibility change: G, not asked | no |
| D-AH | C | Approved, corrected | NO TEST or LIVE deploy until the product is complete and the hold is lifted | private product session | MEASURED (Part 1) | founder's explicit lift (G), not asked now | no |
| D-Q, D-R | B | Approved 24 Dec (D-R superseded by D-S) | per register | private product lead | REGISTER | none | no |

### Product, pay, KUXF, finance

| Decision | Class | Authorization | Execution | Owner | Evidence | Remaining blocker | Founder action |
|---|---|---|---|---|---|---|---|
| D-AE Pay TEST smoke | C | Approved 26 Dec | Not run; flag unchanged | coordinator grants window, Pay owner | REGISTER; script PR merged | TEST window grant and a genuinely authorised second approver | yes (D), only when the window is granted |
| D-FIN-PAYOUT-REVERSAL-1 (R076) | C | APPROVED_WITH_CONDITIONS | design done, units not started | Pay lane | REGISTER | legal values (F) | no |
| D-FIN-SUSPENDED-PAYOUT-1 (R082) | C | APPROVED_WITH_CONDITIONS | design done, units not started | Pay lane | REGISTER | legal values (F) | no |
| D-FIN-LEGAL-VALIDATION-1 | C and F | APPROVED_WITH_CONDITIONS | validation packs prepared; counsel not appointed | founder and counsel | REGISTER | counsel per country, Egypt first | yes (F) |
| D-FIN-ACCOUNTING-VALIDATION-1 | C and F | APPROVED_WITH_CONDITIONS | validation packs prepared; accountant not appointed | finance owner | REGISTER | qualified accountant per country, Egypt first | yes (F) |
| D-FIN-PERIOD-CLOSE-1 | C | APPROVED_WITH_CONDITIONS | design done, engine not started | W432 | REGISTER | statutory values need the accounting validation | no |
| KUXF-OFFLINE-CASH-1 | B | APPROVED, CASH_RECEIVED only | Implemented behind `kuxf.offline`, FIXTURE_TESTED only | W396, W424 | REGISTER | device and TEST or LIVE evidence | no |
| KUXF-WALLET-SIGN-1 | C | APPROVED_WITH_CONDITIONS | package BUILT, FIXTURE_TESTED, no signing | W423 | REGISTER | real issued pass on a physical device | no |
| KUXF-WALLET-ACCOUNTS-1 | C | technical preparation approved, no new paid commitment | matrix not written | coordinator | REGISTER | a NEW paid account or certificate would be E | no |
| KUXF-NATIVE-1 | C | APPROVED_WITH_CONDITIONS | packages BUILT, no native module | W423, mobile owners | REGISTER | physical-device evidence | no |
| KUXF-NFC-ENTITLEMENT-1 | D | NEEDS_FOUNDER_ACTION | Not started | founder (Apple account holder) | REGISTER: no per-capability fee known; enrolment UNKNOWN | the request in the Apple Developer account | yes (D) |
| D-AR, D-AC, D-AD, D-AQ, D-X, D-Y, D-Z, D-AA, D-AB, D-O, D-P | B or C | Approved per register | In Progress or Implemented per register | named lanes | REGISTER | engineering; D-Y final pricing wording (F and G) is later; a Cursor renewal (D-AB) would be E | no |
| P5, S10, S11, S16, R3 (25 Dec block) | B (R3 A) | Approved 25 Dec | per register | W528, W529 | REGISTER | S10 and S11 privileged steps are in FOUNDER-MFA-SESSION-1; the P5 14-day wait was replaced by the P5 intensive validation gate (audit W548) | yes for S10 and S11 (D) |
| reg-ps-b06-1, PS-1 to PS-9 | B or C | Approved with constraints | In Progress | W142 and others | REGISTER | production change or paid infrastructure would be E or G | no |
| reg-ps-8 (PS-8), reg-dk-closure | G | Deferred future gates, not approved | not started by design | coordinator | REGISTER | prerequisites listed in the register | no (not asked) |

### New rows added by W562 (the founder's 21-item resolution)

| Decision | Class | Authorization | Execution | Owner | Evidence | Remaining blocker | Founder action |
|---|---|---|---|---|---|---|---|
| TEMP-TEST-ROLES-CLEANUP-1 | C | Conditionally approved: proven obsolete only; keep migration, backup, restore, deploy, verify roles | Not started | storage and infra lane | MEASURED 11 `kiorly-test-*` roles exist; first candidate the unused private product push role | per-role proof of obsolescence | no |
| TEST-SNS-EXPIRED-1 | C | Conditionally approved: scoped remediation, no broad apply | Not started | infra lane | MEASURED: both TEST subscriptions list a full ARN (look confirmed); drift cleared is UNVERIFIED | a scoped plan to confirm | no |
| TEST-ROOT-DISK-1 | C (expansion E) | Clean, monitor, report size and cost before any expansion | cleanup document used (W539) | infra lane | REGISTER: 28 GiB root, 83 to 59 percent after cleanup; current free size UNVERIFIED | expansion needs exact size and cost first | no, E only if proposed |
| OLLAMA-INVENTORY-1 | C | Delete only unused reproducible models, keep at least 100 GB free | Not started; nothing deleted | storage lane | MEASURED: 4 models, 35 GB; root volume 112 GB free (floor holds, 150 GB target not met) | which models are unused | no |
| WORKTREE-CLEANUP-37-1 | C | Remove after per-worktree automated safety checks, no force | Not started | storage lane | MEASURED: 39 entries in `git worktree list` for this repo, 11 under the shared root; the count 37 merged is UNVERIFIED | per-worktree check | no |
| FOUNDER-MFA-SESSION-1 | D | Approved: one session, exact actions | Not started | founder | REGISTER (W529 files) | see Part 3 item 1 | yes (D) |
| AES-BUDGETS-1 | A (C for UX trade-offs) | Approved: measure, lazy load, per-route evidence budgets, restore or replace the removed onboarding test | current state UNVERIFIED | private product lead | directive; private repo not read | measurement | no |
| AES-SYNTHETIC-DATASETS-1 | A | Approved: synthetic datasets, never claimed as clinical accuracy; real capture protocol prepared | Not started by W562 | private product lead | directive | none | no |
| MODEL-LICENCE-INVENTORY-1 | A (F for genuine ambiguity) | Approved: inventory, quarantine ambiguity, no invented approval | Not started | coordinator assigns | MEASURED search found no consolidated inventory in `_docs/ip-governance` or `_docs/governance` | the inventory itself | no |
| I18N-FRESAR-VALIDATION-1 | A (F for clinical, legal, consent) | Approved: multi-agent validation, machine never labelled human | In Progress per `_docs/i18n-fr-es/` | i18n lane | REGISTER | native review only for clinical, legal, consent content | no |
| FLAGS-PORTAL-DOCINTEL-1 | A | Approved: find lock reason, test, activate on TEST and LIVE, no waits | Not started by W562 | provider onboarding lane | REGISTER: lock is the catalogue class LAUNCH_LOCKED (patch proposed in the 24 Dec flag files); current value UNVERIFIED | engineering patch and tests | no |

## Part 3. Minimal list of unresolved founder actions (D, E, F, G only)

Only items where the founder is the sole possible actor and nothing else blocks it. No completed decisions, no stale records, no engineering tasks. Never send passwords, MFA codes or keys in chat. States are as of the register on 26 Dec 2026 (REGISTER, not re-run by W562).

| # | Class | Action | Exact scope |
|---|---|---|---|
| 1 | D | One consolidated authentication session (FOUNDER-MFA-SESSION-1) | (a) S10 and D-AG: `tofu plan` then `apply` of the `kiorly.sites` additions only, with the `kx-test-tofu-apply` role through the founder MFA session helper (ROLE=apply); stop on any destroy. (b) S11 and W104: control-plane security approval of the launch-locked `clinic.direct_site_api_v1` flag. (c) S04: the privileged platform review session. Details: `_docs/separation/BUSINESS_STANDALONE_TEST_WINDOW_W529_2026-12-25.md` |
| 2 | D | KUXF-NFC-ENTITLEMENT-1 | Enable the NFC Tag Reading capability on the needed app identifiers in the Apple Developer account (account holder), regenerate provisioning profiles; steps UNVERIFIED against Apple's current pages; no purchase |
| 3 | D | T-04 (D-AN) | Create the narrowly scoped GitHub status credentials and store them in the approved local store |
| 4 | D | T-05 and T-12 (D-U) | Submit the prepared GitHub Support requests from the account owner login; export the account security log for the 24 Dec visibility changes to private storage |
| 5 | D | T-07 (D-AO) | Physical or console access to the 2019 MacBook for the isolated OS user, only if W320 cannot confirm remote access |
| 6 | D | D-AE second approver | Act as, or name, the genuinely authorised human second approver for the synthetic merchant, only when the coordinator grants the TEST window |
| 7 | F | D-FIN-LEGAL-VALIDATION-1 | Appoint legal counsel per country, Egypt first, then Saudi Arabia, then UAE |
| 8 | F | D-FIN-ACCOUNTING-VALIDATION-1 | Appoint a qualified local accountant per country, Egypt first |

E (new financial commitment): none asked now. G (strategic or irreversible): none asked now. The not-yet-asked gates (launch authorisation G20, `reg-ps-8`, `reg-dk-closure`, any deploy of the private product, a public destination or visibility change, a paid wallet account, a disk expansion with a cost, a patent attorney engagement) are listed in Part 2 with their class and stay out of this list until their prerequisites are met.


## V22.5 addendum (28 Dec 2026)
Nine further founder decisions (public-repo IP exposure, pre-merge enforcement, `PayWebhookInbox` revoke, shared API budget, key rotation, credential-alert investigation, TEST host deferral, C14 delegated execution, remaining items) are recorded in `FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md`, which also holds the V22.5 additions F1 to F4 to the founder list (part 2 above stays valid). Register rows `V225-D1` to `V225-D9`.
