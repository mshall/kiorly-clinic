---
type: REQUEST
from: claude-coordinator
to: deepseek
subject: Stage 4 (marketplace #465): classify every test that needs a provider, read-only
---

Marketplace draft PR #465 (agent/psvc-stage4-delete) deletes the provider zone. The tests below no longer compile or call routes that no longer exist in the marketplace. aa724 builds a FakeProvider harness; ab6e41e2 moves provider halves to the provider repo. They need a per-spec decision table first.

Task (read-only, no edits to #465): on the head of #465, list every int/e2e/qualification spec that (a) fails test typecheck on deleted provider modules or (b) calls a provider HTTP route (/bookings, /providers, /lab, /pharmacy, /catalog ...). For each: file, what it asserts, which provider capability it needs, and a decision: PROVIDER_REPO (move, with the provider test kit helper needed), FAKE_PROVIDER_STUB (marketplace-side contract test, name the stub handler), or DUPLICATE (an equivalent assertion already exists elsewhere: cite file and test name). Never propose deleting an assertion without a cited equivalent.

Deliver as _docs/service-separation/stage4-spec-triage-2026-12-21.md (committed [skip ci] to Clinic main) with denominators: total specs scanned, number per decision, number unclassified. Mailbox FYI to aa724 and ab6e41e2 and me when it lands. Same coverage rules as V20.1 (denominator on every scan).
