import { Body, Controller, Get, Headers, HttpCode, NotFoundException, Param, Post, Query, Req, Res } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { createHash } from "node:crypto";
import { clientIpOf } from "../common/http-hardening";
import { IdentityRateLimiter } from "../patient-identity/identity-rate-limiter.service";
import { stripNonDigits, toAsciiDigits } from "@kiorex/patient-identity";
import { KioskAssistDto, KioskCheckInDto, KioskIdentifyDto, KioskNewPatientDto, KioskPassportRedeemDto } from "./kiosk.dto";
import { KioskService, type ResolvedKioskSession } from "./kiosk.service";

type Req_ = { headers?: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string }; ip?: string };
type Res_ = { setHeader: (k: string, v: string) => void };
export const KIOSK_SESSION_UNAVAILABLE = "KIOSK_SESSION_UNAVAILABLE";

/**
 * Public kiosk API (no login): every call carries the kiosk session secret in `X-Kiosk-Token`. The secret is a bearer credential of the TABLET: it is never logged,
 * answers are no-store, and every refusal of it (unknown, revoked, expired, wrong secret, flag off for a revoked tenant is a 403 only after the session resolves) is the same 404.
 * Anti-enumeration is identical to public registration: new-patient never reads patients; lookups need TWO agreeing identifiers and answer only "found a booking" or "please see reception".
 * Throttled per address, per kiosk session and (lookups) per identifier. The kiosk never receives a name, a candidate list or a count.
 */
@ApiTags("public")
@Controller("public/kiosk")
export class KioskPublicController {
  constructor(private readonly kiosk: KioskService, private readonly limiter: IdentityRateLimiter) {}

  private async session(req: Req_, res: Res_, token: string | undefined, kind: string, perIp: number, perSession: number): Promise<ResolvedKioskSession> {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    const tk = createHash("sha256").update(token ?? "").digest("hex").slice(0, 16);
    await this.limiter.enforce(`pid-kiosk:${kind}:ip:${clientIpOf(req)}`, perIp, 60_000);
    await this.limiter.enforce(`pid-kiosk:${kind}:t:${tk}`, perSession, 60_000);
    const s = await this.kiosk.resolve(token);
    if (!s) throw new NotFoundException({ code: KIOSK_SESSION_UNAVAILABLE, message: "This kiosk is not available" });
    return s;
  }

  /** Per identifier: five tries per 15 minutes, whatever the address, so a visitor cannot walk a phone number through dates of birth. */
  private async throttleTarget(s: ResolvedKioskSession, i: KioskIdentifyDto): Promise<void> {
    const target = createHash("sha256").update(`${s.tenantId}|${stripNonDigits(toAsciiDigits(i.phone ?? i.nationalId ?? i.bookingRef ?? ""))}|${(i.bookingRef ?? "").toUpperCase()}`).digest("hex").slice(0, 24);
    await this.limiter.enforce(`pid-kiosk:target:${target}`, 5, 15 * 60_000);
  }

  @Get("session")
  @ApiOperation({ summary: "Public: branch display name, locales and the idle timeout for a valid kiosk session; the same 404 for any invalid one" })
  @ApiOkResponse()
  async info(@Headers("x-kiosk-token") token: string | undefined, @Req() req: Req_, @Res({ passthrough: true }) res: Res_) {
    const s = await this.session(req, res, token, "info", 60, 30);
    const info = await this.kiosk.publicInfo(s);
    if (!info) throw new NotFoundException({ code: KIOSK_SESSION_UNAVAILABLE, message: "This kiosk is not available" });
    return info;
  }

  @Post("assist")
  @HttpCode(200)
  @ApiOperation({ summary: "Public (V5.1, OFF by default): the kiosk receptionist answers branch opening hours and address from the branch's own records, refuses medical questions, gives emergency guidance, and sends everything else to reception. No patient data is read or returned. Throttled per address and per kiosk session." })
  @ApiOkResponse()
  async assist(@Headers("x-kiosk-token") token: string | undefined, @Body() body: KioskAssistDto, @Req() req: Req_, @Res({ passthrough: true }) res: Res_) {
    const s = await this.session(req, res, token, "assist", 30, 30);
    return this.kiosk.assist(s, body.text);
  }

  @Post("new-patient")
  @HttpCode(201)
  @ApiOperation({ summary: "Public: new patient (minimal fields and consent). Creates a request for reception (channel KIOSK) and a queue number. No patient is created or read. Idempotent on idempotencyKey." })
  @ApiOkResponse()
  async newPatient(@Headers("x-kiosk-token") token: string | undefined, @Body() body: KioskNewPatientDto, @Req() req: Req_, @Res({ passthrough: true }) res: Res_) {
    const s = await this.session(req, res, token, "submit", 12, 30);
    return this.kiosk.newPatient(s, body);
  }

  @Post("check-in")
  @HttpCode(200)
  @ApiOperation({ summary: "Public: returning patient check-in. Needs two agreeing identifiers (phone+date of birth, phone+national id, national id+date of birth, or booking reference+date of birth). Answer: FOUND with a queue number, or SEE_RECEPTION." })
  @ApiOkResponse()
  async checkIn(@Headers("x-kiosk-token") token: string | undefined, @Body() body: KioskCheckInDto, @Req() req: Req_, @Res({ passthrough: true }) res: Res_) {
    const s = await this.session(req, res, token, "lookup", 10, 30);
    await this.throttleTarget(s, body);
    return this.kiosk.checkIn(s, body);
  }

  @Post("appointment")
  @HttpCode(200)
  @ApiOperation({ summary: "Public: appointment lookup, same two-identifier rule as check-in. Answer: FOUND (today's time) or SEE_RECEPTION. Nothing is written." })
  @ApiOkResponse()
  async appointment(@Headers("x-kiosk-token") token: string | undefined, @Body() body: KioskIdentifyDto, @Req() req: Req_, @Res({ passthrough: true }) res: Res_) {
    const s = await this.session(req, res, token, "lookup", 10, 30);
    await this.throttleTarget(s, body);
    return this.kiosk.appointmentLookup(s, body);
  }

  @Post("passport/redeem")
  @HttpCode(200)
  @ApiOperation({ summary: "Public: scan a Kiorly Health Passport at the kiosk. The released details become a request for reception; no candidate is shown here." })
  @ApiOkResponse()
  async passportRedeem(@Headers("x-kiosk-token") token: string | undefined, @Body() body: KioskPassportRedeemDto, @Req() req: Req_, @Res({ passthrough: true }) res: Res_) {
    const s = await this.session(req, res, token, "passport", 10, 20);
    return this.kiosk.passportRedeem(s, body);
  }

  @Get("passport/approvals/:id")
  @ApiOperation({ summary: "Public: poll a pending kiosk passport scan" })
  @ApiOkResponse()
  async passportPoll(@Headers("x-kiosk-token") token: string | undefined, @Param("id") id: string, @Query("key") key: string | undefined, @Req() req: Req_, @Res({ passthrough: true }) res: Res_) {
    const s = await this.session(req, res, token, "passport-poll", 60, 90);
    return this.kiosk.passportPoll(s, id, (key ?? "").slice(0, 80));
  }
}
