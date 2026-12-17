/**
 * W-7 under concurrency (real Postgres): the daily credit maintenance (expiry sweep + "Sigma ledger = balance" repair) runs while the live Clinic grants and
 * consumes credits. The repair must never overwrite a balance that a grant or consume changed while it was checking: balance = Sigma ledger afterwards.
 *
 * Root cause found from a money-coverage flake (cr05c W-7 balance 107 vs ledger 108; cr05b draw-down 60 vs 10): the repair read every wallet first, summed
 * each ledger later, then wrote the computed balance unconditionally (no transaction, no lock, no version check), so a grant committed in between was lost.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { CreditReason, Prisma } from "@prisma/client";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { CreditWalletService } from "./credit-wallet.service";

const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const D = (n: number) => new Prisma.Decimal(String(n));
const suffix = `cr05d-${Date.now()}`;

async function invariant(tenantId: string) {
  const w = await prisma.creditWallet.findUniqueOrThrow({ where: { tenantId } });
  const ledger = await prisma.creditLedgerEntry.aggregate({ where: { walletId: w.id }, _sum: { amount: true } });
  return { balance: w.balance.toFixed(2), ledger: (ledger._sum.amount ?? D(0)).toFixed(2) };
}

describe("W-7 under concurrency: the daily balance repair never loses a grant or consume made meanwhile", () => {
  let a = "", b = "";
  const live = new CreditWalletService(svc);
  before(async () => {
    await prisma.$connect();
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const mk = (n: string) => prisma.tenant.create({ data: { name: `${n} ${suffix}`, nameAr: `${n} ${suffix}`, baseCurrency: "EGP", marketId: market.id, deploymentCell: "frankfurt" } });
    a = (await mk("A")).id;
    b = (await mk("B")).id;
    await live.grantInTransaction({ tenantId: a, amount: D(100), reason: CreditReason.GOODWILL, note: "seed" });
    await live.grantInTransaction({ tenantId: b, amount: D(500), reason: CreditReason.GOODWILL, note: "seed" });
  });
  after(async () => { await prisma.$disconnect(); });

  it("ordering: a grant committed after the repair listed the wallets and another after it summed the ledger are both kept", async () => {
    // a prisma that lets the live Clinic commit a grant at the two moments the old repair was exposed (after listing wallets, after summing a ledger)
    let walletA = "";
    let listed = false, summed = false;
    const hooked = new Proxy(prisma, {
      get(target, prop, recv) {
        if (prop === "creditWallet") {
          return new Proxy(target.creditWallet, { get(t, p) {
            if (p !== "findMany") return Reflect.get(t, p);
            return async (args: unknown) => {
              const rows = await t.findMany(args as never);
              if (!listed) { listed = true; await live.grantInTransaction({ tenantId: a, amount: D(1), reason: CreditReason.GOODWILL, note: "meanwhile 1" }); }
              return rows;
            };
          } });
        }
        if (prop === "creditLedgerEntry") {
          return new Proxy(target.creditLedgerEntry, { get(t, p) {
            if (p !== "findMany" && p !== "aggregate") return Reflect.get(t, p);
            return async (args: { where?: { walletId?: string } }) => {
              const rows = await (t as unknown as Record<string, (x: unknown) => Promise<unknown>>)[p as string](args);
              if (!summed && args?.where?.walletId === walletA) { summed = true; await live.grantInTransaction({ tenantId: a, amount: D(1), reason: CreditReason.GOODWILL, note: "meanwhile 2" }); }
              return rows;
            };
          } });
        }
        return Reflect.get(target, prop, recv);
      },
    }) as unknown as PrismaService;
    walletA = (await prisma.creditWallet.findUniqueOrThrow({ where: { tenantId: a } })).id;
    await new CreditWalletService(hooked).runDailyCreditMaintenance();
    const r = await invariant(a);
    const injected = (listed ? 1 : 0) + (summed ? 1 : 0); // the old repair hit both moments; the fixed one sums the ledger under the wallet lock
    assert.ok(listed, "a grant was committed after the wallets were listed");
    assert.equal(r.ledger, (100 + injected).toFixed(2));
    assert.equal(r.balance, r.ledger, "balance equals the ledger after the repair (no grant lost)");
  });

  it("parallel: repairs running during 40 grants and consumes leave balance = Sigma ledger = Sigma remaining", async () => {
    for (let round = 0; round < 3; round++) {
      const ops: Promise<unknown>[] = [];
      for (let i = 0; i < 20; i++) {
        ops.push(live.grantInTransaction({ tenantId: b, amount: D(2), reason: CreditReason.GOODWILL, note: `g${round}-${i}` }).catch(() => undefined));
        ops.push(live.consume(b, 1, CreditReason.KIOREX_FEE_OFFSET, { idempotencyKey: `c-${suffix}-${round}-${i}` }).catch(() => undefined));
        if (i % 5 === 0) ops.push(live.runDailyCreditMaintenance());
      }
      await Promise.all(ops);
      const r = await invariant(b);
      assert.equal(r.balance, r.ledger, `round ${round}`);
      const w = await prisma.creditWallet.findUniqueOrThrow({ where: { tenantId: b } });
      const lots = await prisma.creditLedgerEntry.aggregate({ where: { walletId: w.id, type: "GRANT" }, _sum: { remaining: true } });
      assert.equal((lots._sum.remaining ?? D(0)).toFixed(2), r.balance, `remaining round ${round}`);
    }
  });

  it("concurrent expiry sweeps expire a lapsed lot exactly once (balance = ledger = remaining)", async () => {
    // Root cause of the recurring cr05b expiry-sweep flake: the daily maintenance runs in every API instance / test process, and two expiry passes
    // could both read the same due lot with remaining > 0 and each write an EXPIRE row, debiting the wallet twice while the lot says remaining 0.
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    for (let round = 0; round < 4; round++) {
      const name = `Exp ${suffix}-${round}`;
      const t = (await prisma.tenant.create({ data: { name, nameAr: name, baseCurrency: "EGP", marketId: market.id, deploymentCell: "frankfurt" } })).id;
      await live.grantInTransaction({ tenantId: t, amount: D(70), reason: CreditReason.GOODWILL, expiresAt: new Date(Date.now() + 5 * 86_400_000) });
      await live.grantInTransaction({ tenantId: t, amount: D(30), reason: CreditReason.ADJUSTMENT, expiresAt: new Date(Date.now() - 1000) });
      await Promise.all([live.runDailyCreditMaintenance(), live.runDailyCreditMaintenance()]);
      const w = await prisma.creditWallet.findUniqueOrThrow({ where: { tenantId: t } });
      const rows = await prisma.creditLedgerEntry.findMany({ where: { walletId: w.id } });
      assert.equal(rows.filter((r) => r.type === "EXPIRE").length, 1, `round ${round}: the lapsed lot expires once`);
      assert.equal(w.balance.toFixed(2), "70.00", `round ${round}: balance`);
      const ledger = rows.reduce((s, r) => s.add(r.amount), D(0));
      assert.equal(ledger.toFixed(2), "70.00", `round ${round}: ledger`);
      const remaining = rows.filter((r) => r.type === "GRANT" && (r.remaining ?? D(0)).gt(0)).reduce((s, r) => s.add(r.remaining ?? D(0)), D(0));
      assert.equal(remaining.toFixed(2), "70.00", `round ${round}: remaining`);
    }
  });
});
