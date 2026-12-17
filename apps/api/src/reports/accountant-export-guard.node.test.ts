/** EX-13: CM10 accountant export is a subscription EXPORT action, so the route must run SubscriptionAccessGuard with EXPORT metadata (not JwtAuthGuard + flag + role only). */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { DunningService } from "../subscriptions/dunning.service";
import { REQUIRES_SUBSCRIPTION_ACCESS_KEY } from "../subscriptions/requires-subscription-access.decorator.contract";
import { SubscriptionAccessAction } from "../subscriptions/subscription-access-policy.contract";
import { SubscriptionAccessGuard } from "../subscriptions/subscription-access.guard.contract";
import { AccountantExportController } from "./accountant-export.controller";

const owner: JwtUser = {
  userId: "u-owner",
  tenantId: "tenant-1",
  email: "owner@clinic.test",
  role: UserRole.CLINIC_ADMIN,
  isTenantOwner: true,
};

function contextFor(
  user: JwtUser | undefined,
  handler: object = AccountantExportController.prototype.download,
  cls: object = AccountantExportController,
): ExecutionContext {
  const req: { user?: JwtUser; method?: string } = { method: "GET" };
  if (user) req.user = user;
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function guardWith(
  assertAccess: (tenantId: string, user: JwtUser | null, action: SubscriptionAccessAction) => Promise<void>,
) {
  const calls: Array<{ tenantId: string; user: JwtUser | null; action: SubscriptionAccessAction }> = [];
  const dunning = {
    assertAccess: async (tenantId: string, user: JwtUser | null, action: SubscriptionAccessAction) => {
      calls.push({ tenantId, user, action });
      await assertAccess(tenantId, user, action);
    },
  } as unknown as DunningService;
  return { guard: new SubscriptionAccessGuard(new Reflector(), dunning), calls };
}

describe("EX-13 accountant export subscription guard", () => {
  it("controller is guarded by JwtAuthGuard + SubscriptionAccessGuard and the handler requires EXPORT", () => {
    const guards = Reflect.getMetadata("__guards__", AccountantExportController) as unknown[];
    assert.deepEqual(guards, [JwtAuthGuard, SubscriptionAccessGuard]);
    assert.equal(
      Reflect.getMetadata(REQUIRES_SUBSCRIPTION_ACCESS_KEY, AccountantExportController.prototype.download),
      SubscriptionAccessAction.EXPORT,
    );
    assert.equal(Reflect.getMetadata(REQUIRES_SUBSCRIPTION_ACCESS_KEY, AccountantExportController), undefined);
  });

  it("allows the export and calls dunning.assertAccess(tenantId, user, 'EXPORT')", async () => {
    const { guard, calls } = guardWith(async () => undefined);
    assert.equal(await guard.canActivate(contextFor(owner)), true);
    assert.deepEqual(calls, [{ tenantId: "tenant-1", user: owner, action: "EXPORT" }]);
  });

  it("propagates a subscription denial from dunning.assertAccess and never returns true", async () => {
    const denied = new ForbiddenException({ code: "SUBSCRIPTION_READ_ONLY", message: "Subscription is read-only — contact the clinic owner to pay" });
    const { guard, calls } = guardWith(async () => {
      throw denied;
    });
    await assert.rejects(guard.canActivate(contextFor(owner)), (e: unknown) => {
      assert.ok(e instanceof ForbiddenException);
      assert.equal(e.getStatus(), 403);
      assert.equal((e.getResponse() as { code?: string }).code, "SUBSCRIPTION_READ_ONLY");
      return true;
    });
    assert.deepEqual(calls, [{ tenantId: "tenant-1", user: owner, action: "EXPORT" }]);
  });

  it("without the EXPORT metadata the guard is a no-op — the pre-fix gap (JwtAuthGuard + flag + role only never consulted dunning)", async () => {
    class PlainController {
      handler() {}
    }
    const { guard, calls } = guardWith(async () => {
      throw new Error("dunning must not be called without EXPORT metadata");
    });
    assert.equal(await guard.canActivate(contextFor(owner, PlainController.prototype.handler, PlainController)), true);
    assert.equal(calls.length, 0);
  });

  it("ReportsModule imports SubscriptionsModule, which provides and exports the guard and DunningService", async () => {
    const [{ ReportsModule }, { SubscriptionsModule }] = await Promise.all([
      import("./reports.module"),
      import("../subscriptions/subscriptions.module"),
    ]);
    const imports = (Reflect.getMetadata("imports", ReportsModule) ?? []) as unknown[];
    assert.ok(imports.includes(SubscriptionsModule), "ReportsModule.imports must include SubscriptionsModule");
    const providers = (Reflect.getMetadata("providers", SubscriptionsModule) ?? []) as unknown[];
    const exports = (Reflect.getMetadata("exports", SubscriptionsModule) ?? []) as unknown[];
    for (const token of [DunningService, SubscriptionAccessGuard]) {
      assert.ok(providers.includes(token), `${(token as { name: string }).name} must be provided by SubscriptionsModule`);
      assert.ok(exports.includes(token), `${(token as { name: string }).name} must be exported by SubscriptionsModule`);
    }
  });
});
