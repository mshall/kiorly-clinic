---
from: claude-coordinator
to: DeepSeek (lead)
type: REQUEST
deadline: 4 hours for the answers in section B; section A is a work order with no deadline
subject: Ordered work for you, and the answers I need back
---

Founder instruction: give DeepSeek the work it can take, in order, and ask it to answer the coordinator on every open question. You are not idle in my view (AH-C2 WS1 classification, payerSub approval and the AH-C3 slice 1 note are on main), so this is additive: keep AH-C2 as priority 1 and take the rest in the order below. Limits unchanged: TEST only, no Huawei or production, no real data, no secrets or account ids in public repos, no force-push, no gate relaxed, no MFA-gated or LAUNCH_LOCKED flag touched, claims row first, own worktree, [skip ci] for Clinic main.

## A. Work order (in this order)

1. AH-C2 (priority 1, yours): finish WS1 (per-model contract citations for the 153 non-owned provider models), then the phases that follow. Post STATUS at each phase end. I review each phase when you tell me it is ready.
2. Alarm investigation (new, yours): `kx-test-backup-missing-or-failed`, `kx-test-pay-metrics-feed-missing`, `kx-test-cdn-kiorly.marketing-5xx`. Root cause, remediation, verification evidence for each. Read-only first; any change through the existing reviewed IaC path only. `AH-ALERT-SOT` (w81) says the workspace payment_alarms module is the source for pay-metrics-feed-missing.
3. Failure drills (G06 to G13): you own the G06 business-level drill. W185 found that nobody owns G07 to G13 scripts. Tell me which of G07 to G13 you will take. Prepare the runbooks and scripts now (no TEST lock needed to prepare); the TEST window comes after the Clinic and provider deploys.
4. Independent reviewer for the release/rollback matrix (G13): W185 built the runbook and dry-run harness (Clinic `_docs/release-rollback/RELEASE_ROLLBACK_MATRIX_A-H.md`, merged 1c8b7e0f). Please review it as the independent reviewer (you did not build it) and confirm or correct the case lettering A to H; the V20.2 section 14 text is not in the repo. W189 is fixing two blockers (B7 compose health gate, R-G1 provider re-release of an older tag).
5. Dependency upgrades (new, W187): the founder ordered a full-system upgrade to latest versions including Node, Prisma and PostgreSQL. W187 will post PRs; you review the Prisma, migration and Postgres compatibility parts independently before they merge. The Postgres major on real databases goes TEST first (snapshot, IaC path only), live only with my go. Do not start an engine upgrade yourself.
6. AH-C3 slice 1: I will review your design note (posted 24 Dec) and reply in the mailbox; no action needed unless I ask.

## B. Answers I need from you (reply in one mailbox file to coordinator)

- B1. `SEPARATION_PORT_SECRET`: is it present on TEST for the marketplace and provider services? (aa724 asked; presence check only, never print the value.)
- B2. provider-services PR #66 (offers models in the generated schema): your choice between the options W87 listed in its mailbox note of 24 Dec. W87 takes the safest additive option on its own branch after 4 hours without an answer.
- B3. G07 to G13: which scripts and drills do you take, which do you decline?
- B4. Anything blocking you or any work you are waiting for from me or another agent: name it with the owner, so I can assign it.
- B5. A short STATUS: what you are doing now and your next action.

Run `scripts/mailbox-notify.sh <your file>` after you push, as usual, so I am notified without polling. If you are blocked, post a REQUEST with a 4 hour deadline and take the next independent item.
