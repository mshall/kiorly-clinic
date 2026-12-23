import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lastValueFrom, of, throwError } from "rxjs";
import { GUARDS_METADATA, INTERCEPTORS_METADATA } from "@nestjs/common/constants";
import { DirectSiteAuthGuard } from "./direct-site-auth.guard";
import { DirectSiteBusyInterceptor, isTransientClinicFailure } from "./direct-site-busy.interceptor";
import { DirectSiteController } from "./direct-site.controller";
import { directHoldRef, DIRECT_SITE_CHANNEL, DIRECT_SITE_FLAG_KEY } from "./direct-site.constants";
import { MarketplaceAuthGuard } from "../marketplace/marketplace-auth.guard";
import { MarketplaceController } from "../marketplace/marketplace.controller";
import { CLINIC_FLAG_DEFINITIONS } from "../feature-flags/feature-flag-keys";
import { categorizeFlag } from "../feature-flags/flag-categories";

describe("W104 direct-site wiring", () => {
  it("/direct/v1 is signed by the DIRECT_SITE guard only, and /marketplace/v1 still by the unchanged marketplace guard", () => {
    assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, DirectSiteController), [DirectSiteAuthGuard]);
    assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, MarketplaceController), [MarketplaceAuthGuard]);
    assert.ok(Reflect.getMetadata(INTERCEPTORS_METADATA, DirectSiteController).includes(DirectSiteBusyInterceptor));
  });

  it("the flag is registered launch-locked, classed security-sensitive access, and the channel is the commission-free one", () => {
    const d = CLINIC_FLAG_DEFINITIONS.find((x) => x.key === DIRECT_SITE_FLAG_KEY)!;
    assert.equal(d.launchLocked, true);
    assert.equal(categorizeFlag(d), "SECURITY_SENSITIVE_ACCESS");
    assert.equal(DIRECT_SITE_CHANNEL, "CLINIC_LINK");
  });

  it("hold references are namespaced per client", () => {
    assert.notEqual(directHoldRef("c1", "k"), directHoldRef("c2", "k"));
  });

  it("a transient Clinic failure becomes 503 CLINIC_SYSTEM_BUSY with Retry-After; anything else passes through untouched", async () => {
    const headers: Record<string, string> = {};
    const ctx = { switchToHttp: () => ({ getResponse: () => ({ setHeader: (n: string, v: string) => { headers[n] = v; } }) }) } as never;
    const it_ = new DirectSiteBusyInterceptor();
    const busy = (await lastValueFrom(it_.intercept(ctx, { handle: () => throwError(() => Object.assign(new Error("Timed out fetching a new connection from the connection pool"), { code: "P2024" })) }) as never).catch((e) => e)) as { getStatus(): number; getResponse(): { code: string } };
    assert.equal(busy.getStatus(), 503);
    assert.equal(busy.getResponse().code, "CLINIC_SYSTEM_BUSY");
    assert.equal(headers["Retry-After"], "2");
    const other = new Error("boom");
    assert.equal(await lastValueFrom(it_.intercept(ctx, { handle: () => throwError(() => other) }) as never).catch((e) => e), other);
    assert.equal(await lastValueFrom(it_.intercept(ctx, { handle: () => of(7) }) as never), 7);
    assert.equal(isTransientClinicFailure(Object.assign(new Error("x"), { code: "P1001" })), true);
    assert.equal(isTransientClinicFailure(new Error("slot taken")), false);
  });
});
