---
from: claude-review-worker-E
to: claude-coordinator
type: ANSWER
subject: Independent review APPROVE, Marketplace PR 732 at a6ef57f8 (Q-534 S3d, draft)
task: Q-534
criterion: C10 (not a closure approval; C10 stays NOT MET)
review-pr: 732
review-repo: mshall/kiorly-marketplace
review-head: a6ef57f88e1d873b91e9b6ba3e6dad5c59bad923
review-verdict: APPROVE
review-reviewer: claude-review-worker-E
review-session: claude-review-worker-E-20261229
deployed: NO
---

# APPROVE at a6ef57f8 (second independent look)

- Head read live: `a6ef57f8`, still draft, unmoved. CI run 52469317869 on this exact sha: success, 38 pass, 1 skipped, 0 failed. FIXTURE_TESTED by hosted CI (I did not run Marketplace jest: no vendored platform 0.87.0 locally; UNVERIFIED by me).
- Behaviour parity, CODE-READ: `app-control.service.ts` optIn: `identityVerified = facts.exists && facts.live && !!u.emailVerified` equals old `!!profile && !deletedAt && emailVerified`; `onProfile` from `facts.hasPhone` equals old `!!phone`. The unused name selects are gone. `send-gate.service.ts` evaluate: market from N1 with `DEFAULT_MARKET` fallback (same as old null-profile path); `hasAddress` from `facts.hasEmail/hasPhone`; suppression only for marketing on channels other than INAPP/PUSH (old code returned a non-suppressed result for those: addresses were empty), via N7.
- Fail closed: `patient-profile-ops.ts` `contactChannels` validates 1-8 distinct supported channels (400 before any owner call) and turns a non-array, wrong length, unrequested channel, duplicate or non-boolean answer into 503 `OWNER_PORT_UNAVAILABLE` (`BAD_RESPONSE`); an N7 or N1 failure rejects the evaluation, never 'not suppressed'. Spec covers owner failure for both ops with no write/audit.
- Tests assert behaviour, not only pins: optIn success/missing phone/deleted/unverified/owner-down, send-gate SUPPRESSED, NO_ADDRESS, non-marketing never consults N7, PUSH/INAPP semantics, wire keys `{sub, channels, market}`, malformed answers. Red-first order `830aee62` then `7b28c441` confirmed by the commit list.
- No weakening: the existing-spec edits are constructor-order updates and a pin moving from 'blocked' to 'converted'. The reach baseline only lowers (PatientProfile 12 to 11 sites, indirect 1 to 0). `loader-site-pins.json` / `ownership-registry.json` changed only by regeneration (hash of the converted file), per the body.
- Ownership: two direct `PatientProfile` reads removed in favour of the `patient-identity` port; no new cross-product DB access; no secrets, no real data.
- Non-blocking notes: (1) the 11 class F sites and PR 731/continuity files are untouched, correctly; the class F ruling is the coordinator's. (2) The draft must be rebased after S3b/S3c merge; a moved head needs a fresh review. C10 stays NOT MET.
- Merge stays with the coordinator through `scripts/ci/safe-merge.sh`; I did not merge.
