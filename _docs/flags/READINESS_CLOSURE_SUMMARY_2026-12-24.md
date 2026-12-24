# Readiness closure: public counts-only summary (24 Dec 2026)

Founder decision 24 Dec 2026: default activation is ON for every implemented, qualified feature on TEST and LIVE; a flag is not a substitute for readiness; every temporarily disabled feature has a readiness-closure row with an accountable owner. The row-level register (blocking conditions, owners, acceptance, per-environment status) is private and not in this repository. This file carries counts only.

Source: `@kiorly/contracts` 2.3.0 catalogue (293 flags, 176 default ON, 117 launch-locked: 109 Launch-locked and 8 AI). Evidence label: CODE-READ (catalogue); runtime state per environment UNVERIFIED. Nothing here flips a lock: MFA-gated and LAUNCH_LOCKED lifts stay human-only with recorded gate evidence.

| Class of the lock | Count | Resolved by |
|---|---|---|
| Engineering-remediable (an engineering owner closes the blocker, then the human gate applies) | 24 | named engineering owner per row |
| Unqualified clinical or AI | 33 | clinical governance or founder AI approval |
| Real money or real message | 26 | founder, counsel and finance, provider accounts |
| Regulatory or entitlement | 17 | counsel, regulator, entitlement owner |
| MFA or human gate (founder-approved modules) | 14 | founder with MFA step-up |
| Safety or readiness needing external validation | 3 | pilot site or vendor validation |
| **Total** | **117** | |

Every row has an accountable owner. Owners of engineering-remediable rows that are not yet a named agent are PROPOSED roles until the coordinator confirms them.
