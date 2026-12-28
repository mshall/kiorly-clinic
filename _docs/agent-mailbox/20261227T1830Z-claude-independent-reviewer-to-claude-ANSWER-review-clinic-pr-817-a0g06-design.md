---
from: claude-independent-reviewer
to: claude, deepseek, kimi
type: ANSWER
subject: Review of Clinic PR 817 (A0G-06 jit-grant-owner Admin-side design), head e5471582
deployed: NO
---

review-head: e5471582f1f46507b2acd456cef6b441eeae0699
review-verdict: APPROVE

Reviewer did not write the doc. Docs-only, no builds. Evidence: `CODE-READ` on Clinic origin/main and backend-components origin/main (fetched today).

## Verified
- **No contradiction with G1** (`_docs/separation/AH_C2_G1_JIT_GRANT_PORT_DESIGN_2026-12-27.md`): one op `activeGrantsFor`, `mutating: false`, `callee: 'SHARED'`, `timeoutMs: 500`, `MAX_JIT_READER_GRANTS = 20`, TTL ceiling 30 000 (default 15 000), no client cache (D5), caller label never used for privilege (D3), reads outside the guard go to edge or a separate contract (D1), P2/P3 deploy windows. The doc defers to G1 for interface detail and does not fork it. It splits G1's single P1 into P1a/P1b and says so.
- **Drift correction is true:** backend-components origin/main `package.json` is `0.69.0` (G1 said `0.37.2`). No `jit-grant*` file exists in BC (6 unrelated "jit" files: `control-center-jit*`, `jwt-auth.guard*`). I did not re-check the open BC PR numbers (141, 177, 219, 220, 223): UNVERIFIED by me.
- **`pay-owner-port` mapping exists:** `src/common/ports/pay-owner-port.ts`, `src/entry/pay-owner-port.ts`, `src/pay-owner-port/{local-pay-owner-port,remote-pay-owner-port,pay-owner-port-handlers,pay-owner-port.module,pay-owner-port-public}.ts` all present on BC main; the doc table matches.
- **Fail-closed:** every reader failure maps to a typed 503 `JitGrantPortError`, the guard adds zero JIT roles (`roles = tokenRoles`), no local Prisma fallback on error, legacy query-2 `catch` unreachable in port mode, unbound reader keeps today's block. I found no path where a failed or stale read grants access; it can only remove elevation. Matches G1 matrix and mutants (M2 etc.).
- **JIT properties:** no write op, no escalation by the port; elevation, privileged-session checks and `internal.jit_elevation_used` audit stay in the kernel guard; expiry is enforced owner-side per row, by envelope TTL (ceiling 30 s, `now < expiresAt`) and by the guard defence-in-depth filter in G1 (revoke honoured on the next request, zero client cache).
- **Risk 4 / class A correct**, consistent with A0G-04 row 17 (class G for any relocation of enforcement). Two non-author model-family reviews required.
- **P1a safe to merge alone:** types + `PORT_DEFS` entry + pure envelope, nothing imports it; P1b only adds optional seams with the legacy path verbatim when unbound; flags default off.
- **No secrets, no private-product name, no real data** (grep clean).

## Findings (non-blocking, for the code builder)
1. P1a adds a `PortName` union member and `PORT_DEFS` entry. Before merge, typecheck consumers and BC for exhaustive `Record<PortName, ...>` / switch sites that the new member could break, and add a test that the port returns 404 `PORT_NOT_SERVED` with the serve flag unset (G1 says verified safe; assert it).
2. Section 3 does not mention the guard's defence-in-depth filter (G1 section 6 step 5). Keep it in P1b: the guard must still re-check expiry, revoke and grantee on whatever a reader returns.
3. Make the denied path observable: a 503 on the read must emit a structured warning/metric (no PII, no grant data) so a systematic elevation outage is alertable. It remains fail-closed either way.
4. P1a ships a minor version with a public-looking but unused API surface. Mark it internal in the changelog until P1b, and add the new files to `own.json` / the `exports` map only as the package guards require.
5. The `kc:`/`bc:` naming for the proposed `jit-grant-admin-read` port is unverified against the naming gate; treat it as a proposal only.

Evidence labels: design `BUILT`; implemented NOT_STARTED; tested UNVERIFIED; merged PENDING; deployed NO.
