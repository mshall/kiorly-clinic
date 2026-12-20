import { BadRequestException, Body, Controller, HttpCode, NotFoundException, Post, Req, UnauthorizedException } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import type { Request } from "express";
import { commsClient } from "@kiorly/engines";
import { CommsHubService } from "./comms-hub.service";

/**
 * ADR-101 status callbacks from the Kiorly hub (CommunicationDelivered / Read / Failed / OptOutRecorded), signed with the webhook scheme and
 * verified against the current and previous callback secret (rotation). Fails closed: no configured secret = 404, bad or stale signature = 401.
 * De-duplicated on the hub's event id. Reply forwarding (communicationReply) and the recipient lookup are not exposed: the Clinic sends contact
 * points inside the signed request and inbound WhatsApp replies stay on the Clinic's own webhook until cut-over.
 */
@ApiExcludeController()
@Controller("webhooks/kiorly/communications")
export class CommsHubController {
  constructor(private readonly hub: CommsHubService) {}

  @Post()
  @HttpCode(200)
  async status(@Req() req: Request & { rawBody?: Buffer }, @Body() body: unknown) {
    const secrets = this.hub.config?.callbackSecrets ?? [];
    if (!secrets.length) throw new NotFoundException();
    const rawBody = req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify(body ?? {});
    const check = commsClient.verifyCommsCallback({ secrets, rawBody, headers: req.headers as Record<string, string | string[] | undefined> });
    if (!check.ok) throw new UnauthorizedException({ code: check.reason });
    const ev = commsClient.parseCommsStatusEvent(rawBody);
    if (!ev) throw new BadRequestException({ code: "COMMS_EVENT_INVALID" });
    return this.hub.applyStatusEvent(ev);
  }
}
