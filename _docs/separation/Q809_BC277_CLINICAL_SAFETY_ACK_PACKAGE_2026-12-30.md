# Q-809 / BC PR 277: clinical-safety acknowledgement package (2026-12-30)

Status: **ACK NOT GIVEN. No acknowledgement and no clinical reviewer approval exists in this file.** This package only prepares the request so the ack can be recorded the moment it is given. Evidence labels: STATIC / CODE-READ from the PR diff and body; reviews cited by the queue row.

## 1. What PR 277 changes

PR: `mshall/kiorly-backend-components#277`, branch `deepseek/q809-clinical-writer`, head `25598e3de2212aa5dbaefb0ce0999a91c4e13eaa` at the time of writing (re-check the live head before recording). Risk 4. Follow-up to merged PR 271 (reader-side H4 fail-closed check, unchanged).

Writer-side rule in `src/relationships/relationship-rules.ts`, applied on both paths that persist a `restrictions` block (`RelationshipsService.request()` and `IdentityLifecycleService.carryOver()`):

- `restrictions.familyScope` must be an array of strings from `PAY | SCHEDULE | CLINICAL`. Anything else is refused with `RELATIONSHIP_FAMILY_SCOPE_INVALID` (never silently dropped).
- `CLINICAL` is stored only when all three hold: the relationship type permits `PRACTISE`, the row carries `PRACTISE`, and `restrictions.purposes` is an array that includes `CARE`. Otherwise `RELATIONSHIP_CLINICAL_SCOPE_NOT_ALLOWED` (request rejects before any DB write).
- `DELEGATED_ACCESS` allows only `VIEW_ORG` and `SCHEDULE`, so a delegation can never be written with `CLINICAL`.
- `carryOver()` strips a disallowed legacy `CLINICAL` from the copied block (keeps `PAY`, `SCHEDULE` and other keys; removes `familyScope` if nothing valid remains).
- Tests: `family-scope-writer.unit.spec.ts`, synthetic data, in-memory fakes, no DB. CHANGELOG entry only otherwise.

Not changed: no schema or migration, no reader change, no F2/F4 consumer wiring, no flag, no deploy. Existing rows are not rewritten. Q-810 free-text redaction is separate.

## 2. Why F2 stays OFF

- The F2 consumer (`delegationDecision`, `relationship-owner-decision-ops.ts`) is the only place a `CLINICAL` family scope would grant another person's clinical data. It stays behind its flag, OFF, regardless of this PR.
- Register row `AH-C2-P12-12-F2` (`_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`, class F): "INACTIVE until validated"; validation needed: privacy and clinical-safety review of a person-to-person link plus access to another person's clinical data.
- `_docs/separation/AH_C2_CODE_GAP_MAP_2026-12-30.md` line 80: BC 277 "blocks activation, not merge"; the activation flag `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` stays off.
- `GLOBAL_AGENT_OPERATING_POLICY.md`: deployment is not activation; anything with an unresolved clinical-safety item deploys behind an OFF flag.
- So merging 277 is a tightening of what can be stored; it enables nothing. Q-809 is not Done until this ack is recorded.

## 3. Clinical-safety risks (patient-facing effects if enabled)

If F2 were later enabled, `CLINICAL` in `familyScope` would let a counterpart account act on another person's clinical data.

| Risk | What 277 does | Residual |
| --- | --- | --- |
| A delegate gets clinical access from a client-supplied JSON block | Refused on `DELEGATED_ACCESS` and on any row without `PRACTISE` + `CARE` | Rule is correct only if the type table (`typeRule`) is correct; the owner should confirm `EMPLOYED_BY`, `WORKS_AT`, `CONTRACTS_WITH` are the only types that may carry `PRACTISE` |
| Malformed scope silently widens or narrows access | Fails closed on bad shape | None known |
| Legacy rows already holding `CLINICAL` | `carryOver` strips it from new rows | Pre-existing rows are not rewritten; a separate clean-up decision is needed before enabling F2 |
| Rule too permissive for non-delegation types | Allows `CLINICAL` on the three types above with `PRACTISE` + `CARE` | Owner may require rejecting `CLINICAL` on every type; DeepSeek's request says that is a one-line tightening in the same PR |
| Free-text leakage | Out of scope | Q-810 |

Data fields touched: `identityRelationship.restrictions` (JSON: `familyScope`, `purposes`), `identityRelationship.permissions`, relationship `type`. No patient name, id number, diagnosis or other PHI is written by this change; the scope value is a label that gates later reads.

## 4. Exact acknowledgement wording the owner must give

The owner replies in their own words, using this text (all-or-nothing; any edit is a reject or a request for change):

> I have read the Q-809 package for `kiorly-backend-components` PR 277 at head `<full 40-char SHA>`. I accept that `CLINICAL` in `restrictions.familyScope` is storable only when the relationship type permits `PRACTISE`, the row carries `PRACTISE` and `restrictions.purposes` includes `CARE`; that `DELEGATED_ACCESS` can never store `CLINICAL`; and that a legacy `CLINICAL` is stripped on carry-over. I understand the F2 consumer stays OFF and that this acknowledgement does not authorise enabling it. Decision: ACCEPT / ACCEPT WITH TIGHTENING (`CLINICAL` rejected on every type) / REJECT. Name, role, date.

## 5. Who the owner is

The repo docs do **not name a person or role-holder**. They describe only:

- "qualified clinical-safety owner", written accept/reject requested via the coordinator: `_docs/agent-mailbox/20261230T1139Z-deepseek-to-kimi-claude-independent-reviewer-claude-coordinator-REQUEST-review-bc-pr277-q809-clinical-writer-and-ack.md` (Ask 2);
- "professional validation arranged by the coordinator; reaches the founder only per class F routing": register row `AH-C2-P12-12-F2` in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`; class F definition in `_docs/governance/FOUNDER_DECISION_GOVERNANCE.md` section 10 and `_docs/governance/FOUNDER_DECISION_RESOLUTION_2026-12-26.md`;
- `_docs/governance/SPECIALIST_REVIEW_POLICY.md`: specialist review is advisory and never a runtime or CI dependency.

Open item: the coordinator must name the owner. Until then the owner is UNASSIGNED. Do not record an agent or AI reviewer as the clinical-safety owner; an agent review is not this acknowledgement.

## 6. Recording checklist (run when, and only when, the owner has answered)

1. Confirm the live PR head: `gh pr view 277 -R mshall/kiorly-backend-components --json headRefOid`. If it differs from the SHA in the ack, the ack covers the old head only; diff the two and ask whether it still stands.
2. Check the ack text matches section 4 and names a person, role and date. A message from an agent paraphrasing a verbal answer is not the ack; ask for the owner's own message or a signed note.
3. Save the owner's message verbatim in the mailbox: `_docs/agent-mailbox/<UTC>-<sender>-to-claude-coordinator-ANSWER-q809-bc277-clinical-safety-ack.md`, then run `scripts/mailbox-notify.sh <file>`.
4. Update the Q-809 row in `_docs/LLM_HANDOFF.md` (`clinical-safety ack still needed` to the recorded decision, with mailbox file name and PR head SHA) and the BC 277 line in `_docs/separation/AH_C2_CODE_GAP_MAP_2026-12-30.md`.
5. If the owner chose ACCEPT WITH TIGHTENING: DeepSeek makes the one-line change on the PR branch, fresh tests and fresh technical reviews on the new head, then re-ask the owner for the new SHA.
6. If REJECT: leave the PR unmerged and open a row for the alternative.
7. After the ack and the merge, Q-809 may be marked Done; F2 activation remains a separate founder-gated decision.

## 7. Founder engineering ruling 2026-12-30

Added after the sections above; nothing above was removed. **The acknowledgement in section 4 has still NOT been given.** This ruling is not that acknowledgement and does not replace it.

1. **Scope tightened.** `CLINICAL` in `restrictions.familyScope` is REJECTED for ALL relationship types (`EMPLOYED_BY`, `WORKS_AT`, `CONTRACTS_WITH`, `DELEGATED_ACCESS`, all family types) until clinical-safety and privacy policy are independently validated. A relationship must never automatically grant access to another person's clinical records; employment, contracting, workplace or family membership must not independently establish clinical authorization. Reuse the existing Passport / Global Identity / consent / delegation / clinical-authorization architecture; no duplicate engine. This supersedes the "ACCEPT" path of section 4 and makes the "ACCEPT WITH TIGHTENING (`CLINICAL` rejected on every type)" option the required direction.
2. **Clinical Safety Lead: `PENDING_QUALIFIED_HUMAN_APPOINTMENT`.** The founder/CTO approves the ENGINEERING direction only and gives NO clinical-safety certification. Privacy and legal validation also need qualified humans. No AI agent may issue, simulate or fabricate any professional acknowledgement; sections 5 and 6 stand (owner UNASSIGNED; an agent review is not the ack).
3. **Merged before the ack (record, not a retroactive ack).** PR 277 was merged as `e9dd82578e4a80432f806a59345642575a2298d6` (2026-12-30, head `25598e3d`; technical approvals only) **before** any formal clinical-safety acknowledgement. No acknowledgement existed at merge time and none exists now. Git history is not rewritten.
4. **Independent verification** of the merged code and the inactive state: `_docs/separation/Q809_BC277_POST_MERGE_VERIFICATION_2026-12-30.md`. Result: no new executable grant path, no reader change, no consumer pin contains 277; the merged writer still allows `CLINICAL` on `EMPLOYED_BY`, `WORKS_AT`, `CONTRACTS_WITH` (storage only), which the ruling now forbids; deployed TEST/LIVE flag values UNVERIFIED (not readable from repos).
5. **Blocks only activation** of the clinical delegation capability, not Marketplace separation, unless a real dependency or exposure is demonstrated (none found).

Follow-up engineering (not started by this note): a new BC PR rejecting `CLINICAL` on every type in `familyScopeWriteError` and stripping it in `carryOver`, plus a decision on legacy rows before any flag-on; F2 stays OFF.
