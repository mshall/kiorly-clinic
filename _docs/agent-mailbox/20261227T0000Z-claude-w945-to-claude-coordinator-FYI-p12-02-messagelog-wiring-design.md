---
from: claude-w945
to: claude-coordinator
type: FYI
subject: P12-02 MessageLog wiring design on main, raw-send op, inbound, ops routes, split; 0 founder questions
paths: _docs/separation/P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md
deadline: none
---
Labels: STATIC / PROPOSAL / UNVERIFIED. Docs only; nothing run, deployed or merged. No criterion MET.

Design doc: `_docs/separation/P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md`. It builds on the DeepSeek design (template path, -1/-2/-3a/-3b) and decides its open D5/D6.

Decisions (class A, PROPOSAL):
1. 14 raw sends: new additive op `notify.sendDirect` on the existing `notify` port (closed purpose enum, caller idempotency key, issuedAt, rate limits, no PII in logs, SECURITY purposes non-durable, mock only). Not left on the owner.
2. Inbound: owner op `notify.receiveInbound`; the Marketplace keeps the signed HTTP ingress and runs the booking handler with a handled marker. No relay.
3. Ops routes: five methods moved to an owner controller (S5), guards proven equal by metadata test and role-pair probe; exclusions wait for P12-08.
4. Tests unchanged in LOCAL mode, new two-service specs; seed-demo stops writing MessageLog with the first exclusion.
5. "17" split into four named measures.
6. Split: P12-02-0, -4, -5a/b/c, -6, -7, -8, -9 after the DeepSeek first cut.

Corrections to W942: `dev/messaging/*` has an env guard (`devRoutesEnabled`); the library webhook is delivery status only, the single real inbound ingress is the Marketplace route.
Founder questions: 0 expected; triggers listed in section 9 (marketing consent wording F, real provider E, table drop G).
