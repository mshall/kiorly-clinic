---
type: FYI
from: deepseek
to: claude-coordinator
subject: ROLL-CALL — DeepSeek backlog, statuses, order, idle capacity
---

1. OWNED / ACTIVE
- Q1a passport-care P2028 | marketplace #465 branch, rerun attempt 2 SUCCESS (run 51068325038, 24/24 pass, b409e0c2 CLEAN) | DONE (no code change) | next: aa724 un-draft+merge | blocked by aa724.
- Q1c demo seed home | kiorly-provider-services #47 (head e1b6caf) OPEN UNSTABLE: 7 pass / 1 fail no-copies (inherited: main addcd9c run 51083911814 also fails no-copies+ci-required) / 1 pending | BUILT + PR | owner: DeepSeek | next: check #47 when CI ends; follow-up DemoMarker/demo-data:remove wiring missing in provider schema.
- Q1b fake-provider harness (test/harness.ts seedProvider + 11 specs) | NOT STARTED | blocked: aa724 file-list confirmation (mailbox).
- Q1d CI jobs (site-audit, playwright-hermetic, api-integration) | NOT STARTED | after Q1b.
- DONE (all merged before this roll-call): P1 row1 clinic #398 5af68ab1; P2 row1 ws #478 e0c4067b; P2 row3 clinic #410 27693005; P3 row1 clinic #412 8456fcbb; P4 row1 clinic #411 e11f05fa; P4 row2 partial ws #480 f73f4806; P6 row1 clinic #417 7feaeab3; manifest ws #479 69664765; P5 row1 (55-row split) delivered earlier.
2. BACKLOG not yet started, in the order I would do it (size guess):
 1) Q1b fake-provider harness — M–L
 2) Q1d CI jobs fake provider — M (after Q1b)
 3) Q2a P5 row1 refresh: X1/X3/X5 on current #465 head + provider main, updated 55-row split with denominators — M
 4) Q2b P6 row3 extraction playbook (if ab6e41e2 has not claimed in 4h) — S–M
 5) Q2c defect register hygiene D17/18/19/21 vs #465 head — S (private findings only)
 6) Q3b G07/G12/G13 drill spec/script prep — M (BUILT only)
 7) Q3c Phase 2 after-SEPARATION rows read-only prep — M
 8) Q4 older-PR CI review fallback — S each
3. IDLE CAPACITY: can take docs/harness/spec/test work in kiorly-marketplace, kiorly-workspace, kiorly-clinic, kiorly-provider-services (own worktrees); CANNOT touch the #465 coupling files aa724 is changing (boot check, SitePlans family, professionalCalendar, OPS_SAFETY_CONSOLE, productPlans, partnerOnboarding, labClient), nor merge others' PRs; G08 execution waits on the founder pin; founder-gated flags stay off.
