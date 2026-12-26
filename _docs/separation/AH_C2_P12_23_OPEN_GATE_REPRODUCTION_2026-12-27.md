# AH-C2 P12-23: executed reproduction of the open counsel gate (F-4) and why the fix is not built yet (W852, 27 Dec 2026)

Status: **docs only.** No library code changed, no PR opened on backend-components. No secret, no PHI, no real data. Money stays MOCK. Counsel values stay class F, INACTIVE. Nothing enabled, no criterion marked MET.
Labels: **EXECUTED** (a scratch test was run locally), **STATIC**, **OPEN**.

## 1. Result

1. **The hole is real and now EXECUTED, not only STATIC.** In backend-components `origin/main` `dc21aa5` (0.40.0), a `PayService` built with no `PAYOUT_ROUTE_GATE_PORT` in real mode (`PAYMENT_MODE=real`) constructs without error and `runPayouts` pays the released deposit out with no counsel check (1 payout, no `heldBack`). With a blocking gate bound the same deposit is held back with the gate's reason. Scratch suite: 2 of 2 passed, i.e. the open behaviour and the control both hold. Run: `jest --selectProjects unit --testPathPatterns w852-open-gate`, load 16 to 21. The scratch file was **not committed** (it asserts the hole; merged as is it would pin the bug). Its body is in section 4.
2. **The fix cannot be built in this library yet (STATIC, 0 hits).** `COUNSEL_RECORD_SOURCE` does not exist at `dc21aa5` (`git grep COUNSEL_RECORD_SOURCE origin/main`: 0). It is created by P12-22 PR-1 (port) and the boot assertion by PR-2. The row P12-23 and W851's test design (`AH_C2_P12_23_COUNSEL_BOOT_FAIL_TEST_DESIGN_2026-12-27.md`) both place the assertion after PR-1. An assertion that names a binding that does not exist would be a fiction, so per the task rule this stops after the reproduction. No open PR on backend-components covers P12-22 (open: 190, 180, 177, 141).
3. **Pre-PR-1 stopgap that is possible and additive, offered as an OPEN choice (not built):** a boot check on the two bindings that exist today (`PAYOUT_ROUTE_GATE_PORT` and `CommissionPolicyService`, mode predicate `cfg().pspMode === 'real'`, same as `CommissionPolicyService.isReal()`), failing in real mode, one aggregated warning in mock mode. Cost: it would later be renamed to the `COUNSEL_RECORD_SOURCE` check, and it adds a minor bump now. Recommendation: do **not** do it separately; ship it inside P12-22 PR-2 where it is already scheduled, because the owner composition (Marketplace today mounts both modules) is unchanged until P12-16 PR-4 and real mode is launch-locked.

## 2. What is missing, precisely

| # | Missing | Where it comes from | Needed before |
|---|---|---|---|
| 1 | `COUNSEL_RECORD_SOURCE` token and `CounselRecordSource` port | P12-22 PR-1 (backend-components, additive minor) | the boot assertion can name it |
| 2 | Boot assertion hook and pure decision function | P12-22 PR-2 | closes F-4 in the library |
| 3 | Owner composition check | P12-16 PR-4 | the owner process is actually the one that runs |
| 4 | Semver | main is 0.40.0; PR 190 lands 0.41.0 (title says 0.38.1, stale); PR-1 and PR-2 take the next minors after whatever is on main at PR time | each PR |

Constructor note for whoever writes PR-2 (EXECUTED finding): `routeGate` is the 13th parameter of `PayService`; a positional test must count seven optionals after `flags`. Prefer the Nest testing module (see `pay-owner-port.module-graph.unit.spec.ts`).

## 3. Verification run

| Check | Result |
|---|---|
| Scratch repro, 2 tests | 2 passed (EXECUTED) |
| Whole unit project run by mistake (path filter was ignored once) | 290 of 292 suites passed, 2 failed: `src/market/app-links.unit.spec.ts` and my first repro (constructor index, fixed). The app-links failure is not mine and was not investigated (UNVERIFIED whether it is pre-existing on `dc21aa5`) |
| Not run | typecheck, test:tools, lint:tree, build (no code change) |

## 4. Reproduction body (for the PR-2 author; adapt, do not merge as is)

```ts
import 'reflect-metadata';
import { PayService } from './pay.service';

/** W852 reproduction (scratch, not committed): real mode, no PAYOUT_ROUTE_GATE_PORT bound -> PayService constructs and a payout run pays out unchecked. */
describe('F-4 open gate (reproduction)', () => {
  const dep = { id: 'p1', clinicId: 'org_1', psp: 'psp_x', currency: 'EGP', amountMinor: 1000, refundedMinor: 0, sponsoredPostedMinor: 0, rewardPostedMinor: 0, corporatePostedMinor: 0, purpose: 'DEPOSIT' };
  const created: any[] = [];
  const tx = { paymentIntent: { updateMany: async () => ({ count: 1 }) }, payout: { create: async (a: any) => { created.push(a.data); } } };
  const prisma: any = { paymentIntent: { findMany: async () => [dep] }, payout: { count: async () => 0 }, $transaction: async (f: any) => f(tx) };
  const mk = (gate?: any) => {
    const s: any = new (PayService as any)(prisma, {}, { enqueue: async () => undefined, register: () => undefined }, {}, {}, undefined, undefined, undefined, undefined, undefined, undefined, undefined, gate);
    s.postLedger = async () => undefined;
    return s as PayService;
  };
  beforeEach(() => { process.env.PAYMENT_MODE = 'real'; created.length = 0; });
  afterEach(() => { delete process.env.PAYMENT_MODE; });

  it('HOLE: real mode, no gate bound: constructs without error and pays out', async () => {
    const s = mk(undefined);
    const r: any = await s.runPayouts({ now: new Date('2026-12-27T00:00:00Z') });
    expect(r.payouts.length).toBe(1);   // paid with no counsel check
    expect(r.heldBack).toBeUndefined();
  });
  it('CONTROL: gate bound and blocking: held back', async () => {
    const s = mk({ blockedReason: async () => 'COUNSEL_NOT_APPROVED' });
    const r: any = await s.runPayouts({ now: new Date('2026-12-27T00:00:00Z') });
    expect(r.payouts.length).toBe(0);
    expect(r.heldBack[0].reason).toBe('COUNSEL_NOT_APPROVED');
  });
});
```

## 5. Not claimed

No fix built, nothing merged, deployed or reviewed. The stopgap in 1.3 is a recommendation only.
