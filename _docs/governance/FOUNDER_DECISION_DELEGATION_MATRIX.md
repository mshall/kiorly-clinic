# Founder decision delegation matrix (founder directive, 26 Dec 2026, section 12; binding for every agent)

Purpose: decide who may decide what, so the founder is asked only for what only the founder can decide, and so nothing waits for a decision nobody needs to make. Companion of `FOUNDER_DECISION_GOVERNANCE.md` (which stays authoritative and is not weakened) and the register `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`.

## 1. Delegated: engineering decisions (engineering coordinator and the owning agent; record the choice in the PR, do not ask the founder)
Routine, reversible technical matters inside approved architecture, quality, security and financial policy:
- architecture details inside an approved design, naming, refactors, module and file placement, library choice that adds no cost or licence risk;
- test design, test data, fixtures, CI tuning that keeps every required gate, check ordering, sharding, caching;
- additive migrations and additive schema, API versions that stay backward compatible, internal contracts;
- PR structure, merge order, work breakdown, agent assignment, branch and worktree handling;
- adapter and port design, kill switches, observability, feature flag registration (default ON policy unchanged; exempt flags unchanged);
- implementation of an approved decision, including units and their order.
Limit: the decision stays reversible, adds no spend, weakens no control, and touches no item of sections 2 to 4.

## 2. Founder required (only the founder decides; prepare the options and a recommendation, never act)
- commercial strategy, pricing, packaging, market launch, partner and provider commercial terms;
- production launch authorization (G01 to G20, G20, MFA-gated and LAUNCH_LOCKED flags, which stay human-only);
- material spend or any new financial commitment, billing and plan changes, purchases (hardware, subscriptions, certificates, accounts with fees);
- creating or changing provider accounts held by the founder (Apple, Google, Huawei, cloud root), anything needing MFA or the account holder;
- financial liability of Kiorly toward providers or patients, and policy changes that move liability;
- material security policy changes, privileged infrastructure access changes, material weakening of quality or security controls;
- regulatory or clinical risk acceptance, irreversible deletion of infrastructure or data;
- IP filings, counsel engagement, defensive publication, repository visibility changes (KRIP rules).

## 3. Legal and compliance: qualified review required (agents prepare technical evidence and options, never the conclusion)
- country legal values: refund windows, recovery caps and schedules, reserve percentages, hold periods and review dates, liability wording, offset authorisation wording, appeal windows, regulatory and judicial order requirements;
- statutory accounting rules, retention periods, tax matters (ADR-011 stands: providers file their own taxes);
- terms of service, provider contracts, consent and privacy wording, signature legal equivalence, data residency;
- clinical content and medical-device classification.
An operation that depends on an unvalidated value stays INACTIVE. Register values: `COUNTRY_LEGAL_VALIDATION_REGISTER.md`. Status while waiting: PENDING_LEGAL.

## 4. Finance owner authority (named finance owners, under RBAC and maker-checker; never an agent alone)
- accounting period close and the period calendar;
- reconciliation exception review;
- authorized adjustments (compensating entries only, never history edits);
- operational payout review;
- approved recovery workflows (refund-after-payout recovery, holds, releases) inside the policy values that legal validation has approved.
Controls: every action is permissioned by role, requires a second person (maker-checker) where the policy says so, and is appended to the audit log. Reopening a closed period is maker-checker. Agents implement the workflow, they do not operate it on real funds.

## 5. Emergency authority (security or financial anomaly)
Authorised actors may contain an anomaly without waiting for the founder: contain a security or financial anomaly, protect a service, apply an emergency disablement (kill switch, flag off, hold on a payout batch, credential revocation under the existing runbook).
Every emergency action must be: authorized (named role, recorded), proportionate (smallest effective scope), auditable (who, what, when, why, evidence), time-limited (expiry or review time stated), and followed by a retrospective review (founder informed, decision recorded or reversed).
Never part of emergency authority: confiscation of funds, transfers of funds, forfeiture, commercial launch activation, lifting a LAUNCH_LOCKED or MFA-gated flag, spend, or weakening a gate.

## 6. Escalation format (use it for every founder ask; one ask per decision)
Decision ID (register row); the exact decision wanted; business impact; engineering impact; security impact; financial impact; legal impact; alternatives (with the non-binding recommendation marked); recommendation; actual cost (a number, or UNKNOWN, never an estimate presented as fact); dependencies; reversibility; rollback; consequence of delay (what is blocked, what is not). Every chat ask also becomes a Pending row in the register.

## 7. Non-blocking rule
A pending decision blocks only its dependent workstream. Mark that step Blocked or PENDING_*, name the decision, and continue the independent work. Approval of one exact change does not generalise to others.

## 8. Reading the matrix
- Unsure which list applies: treat it as the stricter list and ask using section 6.
- The matrix never grants authority over: Aesthetics IP, Shall Control Center, credentials, MFA codes, production data, real payments.
- Changes to this matrix are additive only and need the founder (they change who decides).
