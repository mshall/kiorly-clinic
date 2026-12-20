import { Controller, Get, Header, NotFoundException, Req, Res } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../prisma/prisma.service";
import { jwksCacheControl, jwksEnabled, jwksEtag, loadJwks } from "./rx-signing";

/**
 * Public key set for prescription signatures (ADR-066): public keys only, cacheable, no auth, no tenant data. Off (404) unless ERX_JWKS_ENABLED is on, so the live
 * Clinic exposes nothing new until a signing key exists. Rotation: the old key stays in the set for the 10 year retention floor. Served outside the `api/v1` prefix.
 */
@ApiTags("public")
@Controller(".well-known/kiorly-erx")
export class RxJwksController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("jwks.json")
  @Header("Cache-Control", jwksCacheControl)
  @Header("X-Content-Type-Options", "nosniff")
  @ApiOperation({ summary: "eRx signature public key set (JWKS; public keys only; cacheable; 404 while eRx signing is off)" })
  @ApiOkResponse()
  async jwks(@Req() req: { headers: Record<string, string | undefined> }, @Res({ passthrough: true }) res: { status(n: number): unknown; setHeader(k: string, v: string): unknown }): Promise<{ keys: unknown[] } | undefined> {
    if (!jwksEnabled()) throw new NotFoundException();
    const body = await loadJwks(this.prisma);
    const etag = jwksEtag(body);
    res.setHeader("ETag", etag);
    if (req.headers["if-none-match"] === etag) { res.status(304); return; }
    return body;
  }
}
