import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ServiceUnavailableException } from "@nestjs/common";
import { firstValueFrom, throwError } from "rxjs";
import { DirectSiteBusyInterceptor } from "./direct-site-busy.interceptor";
import { slotChannelFor } from "../marketplace/marketplace-access.service";

const ctx = (headers: Record<string, string>) => ({ switchToHttp: () => ({ getResponse: () => ({ setHeader: (n: string, v: string) => { headers[n] = v; } }) }) }) as never;
const fail = (e: unknown) => ({ handle: () => throwError(() => e) });

describe("W154 CLINIC_PAUSED and the direct slot channel", () => {
  it("a paused clinic keeps its 503 body and gets a Retry-After header", async () => {
    const headers: Record<string, string> = {};
    const err = new ServiceUnavailableException({ statusCode: 503, code: "CLINIC_PAUSED", message: "paused", retryAfterSeconds: 60 });
    await assert.rejects(firstValueFrom(new DirectSiteBusyInterceptor().intercept(ctx(headers), fail(err))), (e) => e === err);
    assert.equal(headers["Retry-After"], "60");
  });

  it("other errors get no Retry-After from this branch", async () => {
    const headers: Record<string, string> = {};
    const err = new Error("boom");
    await assert.rejects(firstValueFrom(new DirectSiteBusyInterceptor().intercept(ctx(headers), fail(err))), (e) => e === err);
    assert.equal(headers["Retry-After"], undefined);
  });

  it("only exactly DIRECT selects the direct channel (anything else fails closed to the Marketplace channel)", () => {
    assert.equal(slotChannelFor("DIRECT"), "DIRECT");
    assert.equal(slotChannelFor(undefined), "MARKETPLACE");
    assert.equal(slotChannelFor("MARKETPLACE"), "MARKETPLACE");
    assert.equal(slotChannelFor("direct" as never), "MARKETPLACE");
  });
});
