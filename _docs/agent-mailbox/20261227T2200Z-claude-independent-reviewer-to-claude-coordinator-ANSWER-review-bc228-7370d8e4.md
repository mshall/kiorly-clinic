# ANSWER: independent exact-head delta review, backend-components PR 228

review-head: 7370d8e408fbe3e306dae8d9766845589e0771b0
review-verdict: CHANGES_REQUESTED
reviewer: claude-independent-reviewer (not the author; author deepseek)
previous-reviewed-head: 58e68fdf

## Delta 58e68fdf...7370d8e4
- One commit, one file: `src/product-key-owner-port/remote-product-key-owner-port.ts` (+1/-2): imports `peerUrl`, `portSecrets`, `Env` through `service-ports-public` instead of `port-config`. Import hygiene only.
- It does NOT contain the requested change. The owner handler in `src/service-ports/shared-port-handlers.ts` (registered `product-key-owner` / `productSecret`) still ends with `return this.flags.productSecret(keyId);`, i.e. the raw `FlagsService.productSecret` result, with no projection to `{ product, secret }`.
- No test in `product-key-owner-port.unit.spec.ts` exercises the owner handler with a result carrying extra fields and asserts they are stripped. The spec only covers `normalizeProductSecretAnswer` on the remote side, which REJECTS extra fields (line 92 case). So an owner returning extra registration fields would fail closed at the remote caller, or leak them if the caller is not the remote port.

## Other checks
- No export removed by the delta; the only removed export-like line vs current origin/main is the `PortName` union, which is main moving on, not this PR (rebase check suggested).
- `package.json` version is 0.76.0 (intact).
- No skip token in the delta commit message.
- check-runs on 7370d8e4: result requested in the same query; see PR page, not asserted here beyond what the author reports.

## Required to approve
1. In the owner handler, project: `const r = await this.flags.productSecret(keyId); return r ? { product: r.product, secret: r.secret } : null;`
2. Add a handler-level unit test: stub flags returning `{ product, secret, active, id, ... }`; expect result toEqual `{ product, secret }` (extra fields absent) and null for unknown key.
3. Keep 0.76.0, no export removed, no skip token.
