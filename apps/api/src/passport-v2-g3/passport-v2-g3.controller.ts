import { Body, Controller, Get, Header, Headers, HttpCode, Param, Post, Query, Res, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { CardsService } from "./cards.service";
import { EntitlementService } from "./entitlement.service";
import { PASSPORT_V2_COMMERCE_FLAG } from "./passport-v2-g3.constants";
import { CardsQueryDto, DefinitionDto, IssueQrDto, IssueReceiptDto, PaymentNoticeDto, PrintOutcomeDto, RedeemQrDto, RefundNoticeDto, RenderReceiptDto, SellDto, UnitsMoveDto, UseUnitsDto } from "./passport-v2-g3.dto";
import { QrService } from "./qr.service";
import { QR_REGISTRY } from "./qr-policy.core";
import { ReceiptService } from "./receipt.service";

/** Receipts, QR registry, cards, packages. Every action needs clinic.passport_v2_commerce_v1 (launch-locked, OFF => 403 FEATURE_DISABLED). */
@ApiTags("passport-v2")
@ApiBearerAuth("bearer")
@Controller("passport-v2")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(PASSPORT_V2_COMMERCE_FLAG)
export class PassportV2G3Controller {
  constructor(private readonly receipts: ReceiptService, private readonly qr: QrService, private readonly ents: EntitlementService, private readonly cards: CardsService) {}

  // ---- P07 receipts
  @Post("receipts") @HttpCode(200) @ApiOperation({ summary: "Issue (idempotent) a frozen receipt from a posted invoice or a completed refund; the claim QR is returned once" })
  issue(@CurrentUser() u: JwtUser, @Body() b: IssueReceiptDto) { return this.receipts.issue(requireTenantId(u), u, b); }
  @Get("receipts/:id") get(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.receipts.get(requireTenantId(u), u, id); }
  @Post("receipts/:id/render") @HttpCode(200) @ApiOperation({ summary: "Render A4, thermal 58/80 mm, PDF (Latin locales) from the frozen snapshot. Never collects money, never re-grants access." })
  async render(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: RenderReceiptDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.receipts.render(requireTenantId(u), u, id, b);
    res.setHeader("Content-Type", r.contentType); res.setHeader("Cache-Control", "no-store, private"); res.setHeader("Referrer-Policy", "no-referrer"); res.setHeader("X-Print-Id", r.printId); res.setHeader("X-Robots-Tag", "noindex");
    return typeof r.body === "string" ? r.body : new StreamableFile(r.body);
  }
  @Post("receipt-prints/:printId") @HttpCode(200) printOutcome(@CurrentUser() u: JwtUser, @Param("printId") id: string, @Body() b: PrintOutcomeDto) { return this.receipts.printOutcome(requireTenantId(u), u, id, b.outcome); }

  // ---- P08 QR registry
  @Get("qr/policies") @ApiOperation({ summary: "The policy registry: audience, purpose, TTL, verification, scope, reuse, redirects, cancellation" })
  policies() { return Object.values(QR_REGISTRY); }
  @Post("qr/issue") @HttpCode(201) @ApiOperation({ summary: "Issue a code for a type whose resource this module can verify; the secret is returned once" })
  issueQr(@CurrentUser() u: JwtUser, @Body() b: IssueQrDto) { return this.qr.issue(requireTenantId(u), u, b); }
  @Post("qr/redeem") @HttpCode(200) @ApiOperation({ summary: "Explicit, confirmed, atomic redemption. Every failure is the same neutral answer." })
  redeem(@CurrentUser() u: JwtUser, @Body() b: RedeemQrDto, @Headers("x-passport-account") account?: string) { return this.qr.redeem(requireTenantId(u), b.secret, { expectedType: b.expectedType, recipient: b.recipient, clinicId: b.clinicId, confirm: b.confirm, accountRef: account, stepUp: false }); }
  @Post("qr/:id/revoke") @HttpCode(200) revokeQr(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.qr.revoke(requireTenantId(u), u, id); }

  // ---- P14 cards
  @Get("cards/:patientId") @ApiOperation({ summary: "Cards in the Vault: passport, appointment, receipt, package, session. sharedDevice=1 redacts." })
  cardsFor(@CurrentUser() u: JwtUser, @Param("patientId") p: string, @Query() q: CardsQueryDto) { return this.cards.forPatient(requireTenantId(u), u, p, { sharedDevice: q.sharedDevice === "1" }); }

  // ---- P15 packages and entitlements
  @Post("packages") @HttpCode(201) createDefinition(@CurrentUser() u: JwtUser, @Body() b: DefinitionDto) { return this.ents.createDefinition(requireTenantId(u), u, b); }
  @Post("entitlements") @HttpCode(201) @ApiOperation({ summary: "Sell a package locally (no Marketplace). Money is referenced, not held." }) sell(@CurrentUser() u: JwtUser, @Body() b: SellDto) { return this.ents.sell(requireTenantId(u), u, b); }
  @Get("entitlements/:id") one(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.ents.get(requireTenantId(u), u, id); }
  @Get("entitlements/:id/reconcile") reconcile(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.ents.reconcile(requireTenantId(u), u, id); }
  @Post("entitlements/:id/hold") @HttpCode(200) hold(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: UseUnitsDto) { return this.ents.hold(requireTenantId(u), u, id, b); }
  @Post("entitlements/:id/redeem") @HttpCode(200) redeem2(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: UseUnitsDto) { return this.ents.redeem(requireTenantId(u), u, id, b); }
  @Post("entitlements/:id/holds/:holdId/release") @HttpCode(200) release(@CurrentUser() u: JwtUser, @Param("id") id: string, @Param("holdId") h: string, @Body() b: UnitsMoveDto) { return this.ents.release(requireTenantId(u), u, id, h, b); }
  @Post("entitlements/:id/reverse") @HttpCode(200) reverse(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: UnitsMoveDto) { return this.ents.reverse(requireTenantId(u), u, id, b); }
  @Post("entitlements/:id/freeze") @HttpCode(200) freeze(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: UnitsMoveDto) { return this.ents.freeze(requireTenantId(u), u, id, b); }
  @Post("entitlements/:id/resume") @HttpCode(200) resume(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: UnitsMoveDto) { return this.ents.resume(requireTenantId(u), u, id, b); }
  @Post("entitlements/:id/payment-notice") @HttpCode(200) pay(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: PaymentNoticeDto) { return this.ents.paymentNotice(requireTenantId(u), u, id, b); }
  @Post("entitlements/:id/refund-notice") @HttpCode(200) @ApiOperation({ summary: "Pay's refund notification: idempotent, never reopens redeemed units" }) refund(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: RefundNoticeDto) { return this.ents.refundNotice(requireTenantId(u), u, id, b); }
  @Post("entitlements/expire-holds") @HttpCode(200) expire(@CurrentUser() u: JwtUser) { return this.ents.expireHolds(requireTenantId(u), u); }
}

/** Public, no auth, no side effect: what a scanner may learn before a person acts. The secret is sent in a header (never the URL), so it never lands in an access log or Referer. */
@ApiTags("passport-v2")
@Controller("public/passport-v2")
export class PublicQrController {
  constructor(private readonly qr: QrService) {}
  @Get("qr/preview") @HttpCode(200) @Header("Cache-Control", "no-store") @Header("Referrer-Policy", "no-referrer") @Header("X-Robots-Tag", "noindex, nofollow")
  @ApiOperation({ summary: "Preview a QR without redeeming it. The secret travels in the x-qr-secret header, never in the URL. Link preview agents and unknown codes get the same neutral answer." })
  preview(@Headers("x-qr-secret") secret?: string, @Headers("user-agent") ua?: string, @Headers("purpose") purpose?: string, @Headers("sec-purpose") sp?: string) {
    if (!secret) return { ok: false, code: "QR_NOT_AVAILABLE" };
    return this.qr.preview(secret, { userAgent: ua, purpose: purpose ?? sp });
  }
}
}
