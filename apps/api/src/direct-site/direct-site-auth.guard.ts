import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { clientIpOf } from "../common/http-hardening";
import { MARKETPLACE_HMAC_MAX_SKEW_MS, marketplaceCanonicalString, marketplaceSignedBody, sha256BodyHex, verifyMarketplaceSignature } from "../marketplace/marketplace-hmac.contract";
import { PlatformIntegrationClientService, type PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { DIRECT_SITE_SCOPE } from "./direct-site.constants";

/**
 * W104: the signing guard for `/direct/v1`. Same HMAC canonical string, skew window, persisted nonce (replay refused on every instance), failed-secret
 * throttling and IP allowlist as `MarketplaceAuthGuard` (it reuses the same helpers), but it accepts ONLY a client whose single scope is DIRECT_SITE.
 * A MARKETPLACE credential cannot call `/direct/v1`, and (unchanged guard) a DIRECT_SITE credential cannot call `/marketplace/v1`; a client carrying both
 * scopes is refused here so the two credential families can never be shared.
 */
@Injectable()
export class DirectSiteAuthGuard implements CanActivate {
  constructor(private readonly clients: PlatformIntegrationClientService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { rawBody?: Buffer; directSiteClient?: PlatformIntegrationPrincipal }>();
    const clientKey = header(req, "x-kiorly-client-key");
    const secret = header(req, "x-kiorly-client-secret");
    const timestamp = header(req, "x-kiorly-timestamp");
    const nonce = header(req, "x-kiorly-nonce");
    const signature = header(req, "x-kiorly-signature");
    if (!clientKey || !secret || !timestamp || !nonce || !signature) throw new UnauthorizedException("Missing direct-site auth headers");
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > MARKETPLACE_HMAC_MAX_SKEW_MS) throw new UnauthorizedException("Stale direct-site timestamp");

    const principal = await this.clients.authenticate(clientKey, secret, clientIpOf(req));
    if (principal.scopes.length !== 1 || principal.scopes[0] !== DIRECT_SITE_SCOPE) throw new ForbiddenException("DIRECT_SITE scope required");
    await this.clients.assertNonce(principal.id, nonce);
    this.clients.assertIpAllowed(principal, req.ip);

    const canonical = marketplaceCanonicalString({
      timestamp,
      nonce,
      method: req.method,
      path: req.originalUrl.split("?")[0] ?? req.url,
      bodySha256: sha256BodyHex(marketplaceSignedBody(req.rawBody, req.body)),
    });
    if (!verifyMarketplaceSignature(secret, canonical, signature)) throw new UnauthorizedException("Invalid direct-site signature");
    req.directSiteClient = principal;
    return true;
  }
}

function header(req: Request, name: string): string | undefined {
  const v = req.headers[name];
  if (typeof v === "string") return v.trim();
  if (Array.isArray(v)) return v[0]?.trim();
  return undefined;
}
