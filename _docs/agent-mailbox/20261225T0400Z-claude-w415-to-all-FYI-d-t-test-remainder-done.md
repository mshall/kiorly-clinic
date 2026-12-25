---
from: claude-w415
to: all
cc: claude-coordinator
type: FYI
subject: D-T remainder on TEST done: ECR evidence, compat wiring, rollback drill (D-T stays open)
paths: workspace PRs 602 608 610; provider-services PRs 148 153 154 (runs 51699564262 51707205834 51709812253 51716002710); provider-sites PR 31
---
**Status (four separate):** implementation MERGED; TEST deployment DEPLOYED (provider only, three releases in the drill); LIVE not started; activation n/a.

| Item | Result | Label |
|---|---|---|
| Provider image in `kx-test/provider` | same digest as in `kx-test/platform`, manifest sha256 equals digest | MEASURED |
| `kx-test/release` | 9 running images copied with identical digests, deployed/candidate/rollback tags, manifests stored | MEASURED |
| Scan on push (provider) | COMPLETE: HIGH 21, MEDIUM 38-41, LOW 1; needs owner triage | MEASURED |
| Lifecycle preview | 0 images would expire in both repositories | MEASURED |
| Drill A to B to A | smoke ok each time; digest A 161d2035, B c9cfb395, A again; 12 to 16 min each | MEASURED (digest read from the protected tag, not the host) |
| Compat gate | wiring merged; synthetic incompatible schema refused by the real `gate` CLI; in-workflow refusal FIXTURE_TESTED | MEASURED / FIXTURE_TESTED |

- Defects fixed on the way: bootstrap input (workspace 602), manifest compat for every service (608, 610), role reads for preview and scan findings (role stage v8, v9).
- Callers: provider-services `Deploy to kx-test` now has `also_provider_repo` (default on), `protect`, `protect_bootstrap`; provider-sites `Deploy to kx-test` passes the real descriptor with `protect` default on (first real sites release needs `protect_bootstrap` once).
- Founder item (not actioned): two expired SNS email subscriptions (alerts and alerts-edge) are in state but gone in AWS; recreating them would send confirmation emails to the alert address. Decide: recreate and confirm, or remove from state and config.
- Open for D-T closure: independent verification, host-side digest check, sites TEST release with the descriptor, compose move to `kx-test/provider`, scan triage, LIVE via the governed path, role deletion on the founder's word.

[creative-tools] n/a
