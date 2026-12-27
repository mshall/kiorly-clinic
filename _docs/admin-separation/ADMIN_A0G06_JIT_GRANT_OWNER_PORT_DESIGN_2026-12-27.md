# A0G-06: `jit-grant-owner` read port, Admin-side delta design and first-PR plan

Author `claude` (session `claude-a0g06-design`), 27 Dec 2026. Task `A0G-06` of `_docs/separation/ADMIN_A0_GAP_TASKS_2026-12-27.md` (row 7). Risk **4** (privileged access control). Class **A** (restrictive or equal; every failure grants nothing; any widening of who is elevated is class D and refused; relocating enforcement is class G, founder only).

**Docs only. No code, no flag, no deploy, no gate, no schema or secret change.** Evidence labels: `CODE-READ` (read on `origin/main` today), `UNVERIFIED` (all runtime behaviour, TEST and LIVE status). Four statuses: implemented `NOT_STARTED` (design `BUILT`) | tested `UNVERIFIED` | merged `PENDING` | deployed `NO`.

## 0. Relation to the existing G1 design (reuse first, no second design)

The full port design already exists on main: `_docs/separation/AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md` (author `kimi`, 344 lines: contract, owner service, signing envelope, fail-closed matrix, guard seam, 14 mutants, rollout P1-P4). It is the authority for every interface detail. This note does **not** restate or fork it. It adds only what A0G-06 needs on top:

1. the Admin-consumer view (what Admin does and does not read through the port),
2. a re-base of the version and placement facts that drifted since G1 was written,
3. the smallest first PR and the review and claim plan.

Claim check (`CODE-READ`, Clinic `origin/main`): `A0G-06` and `jit-grant-owner` have **no** claim row in `_docs/LLM_HANDOFF.md` section 0b and no mailbox claim; backend-components `origin/main` has **0** files matching `jit-grant*`, and no open BC PR touches it (open: 177, 219, 220, 223, 141). The only match for a similar port is `pay-owner-port` (the pattern to follow). The coordinator note `20261227T1620Z` told DeepSeek to take A0G-06 only "if nobody holds it": this design PR does not take the code build; it unblocks whoever does.

## 1. Port interface (what Admin needs: one read-only op)

From G1 section 3, unchanged: port `jit-grant-owner`, single op `activeGrantsFor`, `mutating: false`, `callee: 'SHARED'` (the `PLATFORM` database zone, `SEPARATION_PEER_SHARED_URL`), `timeoutMs: 500`.

```ts
activeGrantsFor({ sub: string, scope: JitGrantScope }): Promise<SignedEnvelope<JitReaderGrant[]>>
// at most MAX_JIT_READER_GRANTS = 20 rows, owner-side per-row validation, no justification text on the wire
```

What Admin reads through it: **only** the per-request elevation question "which JIT roles does subject X hold right now in scope S", needed wherever an Admin process embeds the shared `JwtAuthGuard` once the table is `PLATFORM` (owner table decision: `ADMIN_A0G04_MODEL_OWNER_DECISION_TABLE_2026-12-27.md` row 17).

What Admin does **not** get from this port (kept out on purpose, same cut as G1 section 2 rows 2-5):

| Admin need | Where it goes instead | Why not this port |
|---|---|---|
| request, approve, reject, cancel, activate, revoke, `revokeAllForGrantee` (PAM workflow) | commands to the owner under the A1 seams (`ADMIN_CONTRACT_SEAMS_A1_2026-12-27.md`, idempotency key = business key), not this read port | writes; this port is `mutating: false` and must stay so |
| PAM list, approvals inbox (`PENDING_APPROVAL`), calendar expiry window, customer-success reads | edge-route to the owner or a separate reviewed read contract (G1 decision D1) | cross-subject, different semantics; folding them in would widen a privileged-access port |

Open item for the coordinator (not blocking P1a): Admin's PAM **list** screen needs a read of other subjects' grants. Recommendation: a second port `jit-grant-admin-read` under `kc:`/`bc:` naming in the A1 batch, never extra ops on `jit-grant-owner`.

## 2. Local vs remote implementations (pay-owner pattern)

Follow `pay-owner-port` exactly (`CODE-READ`: `src/common/ports/pay-owner-port.ts`, `src/pay-owner-port/{local-pay-owner-port,pay-owner-port-handlers,pay-owner-port.module,pay-owner-port-public}.ts`, `src/entry/pay-owner-port.ts`). G1 section 3-4 and 7 name the files; the mapping is:

| Role | pay-owner file | jit-grant file (G1) | Behaviour |
|---|---|---|---|
| leaf contract | `common/ports/pay-owner-port.ts` | `common/ports/jit-grant-port.ts` | types, `JIT_GRANT_READER` symbol, input validator, no Nest, no Prisma |
| local | `LocalPayOwnerPort` | `LocalJitGrantReader` | in-process Prisma on the owner; evaluates `elevatingRolesOf` and `grantAppliesTo` on the **same row** |
| remote | `RemotePayOwnerPort` | `RemoteJitGrantReader` | `HttpPortTransport`, `retries: 0`, deadline 500 ms, **no client cache** (D5), verifies the signed response envelope |
| handlers | `PayOwnerPortHandlers` | `JitGrantPortHandlers` | registers on `PortRegistry`; throws at boot if served without a registry; refuses with `503 JIT_GRANT_OWNER_NOT_LOCAL` when not local |
| module | `PayOwnerPortModule` | `@Global() JitGrantPortModule.register({ withReader })` | `ServicePortsModule` only when `isPortServed('jit-grant-owner')`; exports `JIT_GRANT_READER` so the guard in `AuthModule` resolves it |
| entry | `entry/pay-owner-port.ts` | `entry/jit-grant-port.ts` | `package.json` `exports['./jit-grant-port']` |

Failure typing: every reader failure (timeout, breaker open, `PORT_NOT_SERVED` 404, 401, 409, bad signature, bad envelope, expired, skew) becomes a typed `JitGrantPortError extends PortError` with status **503**. The guard catches it and adds **zero** JIT roles (`roles = tokenRoles`). No local Prisma fallback on error, no end-user 503, and the legacy query-2 `catch` that adds unvalidated roles is never reached in port mode.

## 3. Enforcement stays in the kernel

The shared `jwt-auth.guard.ts` keeps deciding. The port returns **grants as data**; elevation, privileged-session checks and the `internal.jit_elevation_used` audit stay in the guard and in Passport. Admin gains no authority by this port: it cannot write a grant, cannot mint a role, and a missing or stale answer can only **remove** elevation. Unbound `JIT_GRANT_READER` (every consumer that does not opt in) runs today's Prisma block verbatim, so Marketplace, Passport and the other embedders are unchanged until their own cut-over PR.

## 4. Auth and signing

Unchanged from G1 section 5: request HMAC-SHA256 via `signPortRequest`/`HttpPortTransport` (timestamp, single-use nonce claimed on `KvPortStateStore`, `PORT_MAX_SKEW_MS = 60_000`), plus the new inner **response envelope** HMAC over `canonicalJson` with `timingSafeEqual`, `reqBodySha256` binding to `(sub, canonicalScope)`, `expiresAt - issuedAt <= 30_000` (default 15 000), current plus previous secret for rotation, strict key allow-lists. The caller label is self-asserted under the shared pair secret (G1 D3): never branch privilege on it; keep `SEPARATION_PORT_ALLOWED_CALLERS` as hygiene and add the Admin caller name only in the owner enablement step (P2), not in P1.

## 5. Re-base of facts that drifted since G1 (`CODE-READ` today)

| G1 text | Today | Consequence |
|---|---|---|
| BC `main` `0.37.2`, PR 186 `0.38.0`, "e.g. `0.39.0`" | BC `origin/main` `package.json` is **`0.69.0`**; open BC PRs 141, 177, 219, 220, 223 | Do not use G1's example numbers. Bump **minor** to the next free number at PR open (`0.70.0` if still free; re-read `package.json` and open PRs, and the ownership/libs pin test, immediately before pushing) |
| `ControlCenterJitGrant` ownership "Admin owned" in the inventory JSON | `PLATFORM` kernel, Admin reads through this port (coordinator, class A, PR 814) | No Admin table, no Admin replica; consumer wiring in Admin waits for the merged BC pin |
| design placement `src/ops/jit-grant*` or `src/auth/jit-grant*` (gap task) | G1 fixed `src/common/ports/jit-grant-port.ts` + `src/jit-grant-port/` | Use the G1 paths (matches the pay-owner layout); the gap-task wording was a placeholder |

## 6. Tests

All from G1 section 9, none run here. Required to claim A0G-06 done: contract parity; fail-closed matrix (expired, revoked, wrong target, wrong scope, self-granted, no justification, owner down, timeout, 404, 401, 409, malformed, expired envelope, skew, forged signature, wrong `reqBodySha256`) each yielding zero JIT; TTL ceiling `30000` asserted; flag OFF means 0 new reads and byte-identical legacy behaviour; patient and public traffic never calls the port; revoke-between-requests honoured on the next request; module-graph test (guard resolves `JIT_GRANT_READER` through the `@Global()` module); **14 mutants** of G1 section 9.2 each killed with a real failing-test count above 0 (at least the 5 named in the gap task: drop expiry check, default allow on error, drop TTL cap, drop subject check, cache the failure). Gates: `typecheck`, `tree-gate`, `cycle-gate`, `package-guards`, `own-registry`, `ci-required` green on the exact head, unpiped output reported.

## 7. Version and release plan (backend-components)

Additive **minor**, no major, no breaking export. `package.json` + `CHANGELOG.md` + `exports['./jit-grant-port']` + `own.json` entries for the new files (claim the exact files before coding, per the gap task). Flags `SEPARATION_PORT_JIT_GRANT_OWNER_SERVE` and `_REMOTE` default **off**, `withReader` default **false**. Consumers pin the merged squash SHA/version (Marketplace P3, Admin runtime later); nothing deploys from the BC PR. P2 owner enablement and P3 cut-over are separate coordinator deploy windows (G1 section 11).

## 8. Risk and review

Risk **4**, class A. Two distinct non-author APPROVEs from two model families (the author is Claude, so DeepSeek + Kimi), the `SPECIALIST_REVIEW_POLICY.md` security checklist applied by hand (advisory, no plugin claim), review keys at the exact head. Any change that could widen elevation, add a client cache above 30 s, add a local fallback on error, or add a write op is refused by design and escalated as class D/G.

## 9. Smallest first PR (P1a, BC, library only)

Split G1's P1 so the first PR is reviewable in one sitting and cannot change any runtime:

| PR | Content | Behaviour change |
|---|---|---|
| **P1a** (smallest) | `src/common/ports/jit-grant-port.ts` (types, constants, `JIT_GRANT_READER`, `canonicalJitScope`, `assertActiveJitGrantsQuery`), `PortName` + `PORT_DEFS` additive entry, `src/jit-grant-port/jit-grant-envelope.ts` (sign/verify, pure) with the envelope forgery matrix and its mutants, `package.json` minor + `CHANGELOG.md` | **None**: nothing imports it, no module, no guard change |
| P1b | local/remote readers, handlers, module, entry, `auth-public.ts` additive exports, guard optional 5th parameter and port branch (verbatim legacy path when unbound), remaining tests and mutants, `docs/JIT_GRANT_PORT.md` | None for unbound consumers (flags off) |
| P2 / P3 | owner enablement, then Marketplace and Admin reader cut-over, via coordinator windows (G1 section 11) | Only after merged pins and TEST evidence |

Process for this design PR: docs-only Clinic PR from `claude/a0g06-design`, claim row in `_docs/LLM_HANDOFF.md` section 0b (this file only), one non-author review via Clinic mailbox REQUEST to `deepseek` and `kimi`. The code builder claims the exact BC files in their own row before P1a.
