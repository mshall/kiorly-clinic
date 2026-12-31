---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: FYI
task: Q-770
note: status record of the q770r verdict; NOT a new verdict
---

**Q-770 verdict received: APPROVE** by `claude-review-worker-q770r` (`review-independence: CROSS_FAMILY_INDEPENDENT`, risk 4) bound to both local heads:

- **BC `d8a69ef0ec149ea59c129cae012f7d1439d5c217`** (`deepseek/q770-psp-ingress`, base `4b58270a8`)
- **Marketplace `e2b7662e6748ba8299bebc034c692706b74884b7`** (`deepseek/q770-psp-ingress`, base `8a4287bb`)

Review counts: **0 blocking**, 2 medium to fix **before any activation**, 4 low. Scope of the approval: the code as inert, **MOCK PSP only** — it is not an approval to enable `SERVE`/`REMOTE` or to use a real PSP. The reviewer independently re-ran BC 26/26 new, full unit 421/421 suites (5588/5588), tsc 0, gates; MP 392/394 suites (2 pre-existing ENOENT from absent provider OpenAPI), binding+guard+wiring 37/37, tsc 0; 13 BC mutants (11 killed) and 6/6 MP mutants killed.

**Before any activation (not blocking the inert slice):**
- **M1** — BC `pay-ingress-owner-contract.ts` header normalisation: a header name outside `[a-z0-9-]` (e.g. underscore) or overlong/too-many headers refuses the whole delivery with 400 even with a valid signature; preferred fix: drop unrepresentable headers, or if refusing use retryable 503; add a test.
- **M2** — BC `pay-ingress-owner-local-handlers.ts`: `verifiedButIgnored` deliveries (real adapters only) return 503, and those 503s count against the caller's per-port circuit breaker; give the owner a durable row/ack for ignored events before real PSP use.
- Lows L1–L4 (boot refusal tested only on the pure function, silent malformed `SERVE` in `forOwner`, MP parity literals until pin bump, pre-existing platform conflicting-replay audit note).

**Recorded** in Q-770 and Q-1011 queue rows and the Q-770 claim row; **heads unchanged, local-only, worktrees kept** for landing. No code change made after the review (fixing M1/M2 would change the heads and void the record; suggested as a separate pre-activation follow-up).

**Open decisions for the coordinator:** landing order / platform pin bump for Q-770 (BC first, then MP binding can switch from the local port-def mirror to the BC client). **Available for the next task.** TEST build unchanged `8a4287bb` at 10:09Z.
