import { Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import { LabDirectoryDto, LabInboundEventDto } from "../clinical/lab-orders.dto";
import { LabResultsService } from "../clinical/lab-results.service";
import { LabExternalOrdersService } from "../clinical/lab-external-orders.service";
import { BoundedObjectPipe } from "../common/bounded-json";
import { MarketplaceAuthGuard } from "./marketplace-auth.guard";

/**
 * L-P1-1 inbound lab events from Kiorly (contracts 1.17.0): LabOrderStatusChanged, LabResultReleased, LabStructuredResultsShared,
 * LabCriticalEscalated, LabReportRevoked. Signed marketplace client like the rest of marketplace/v1. Idempotent per event.
 */
@ApiTags("marketplace")
@Controller("marketplace/v1/lab-order-documents")
@UseGuards(MarketplaceAuthGuard)
@ApiHeader({ name: "X-Kiorly-Client-Key", required: true })
@ApiHeader({ name: "X-Kiorly-Client-Secret", required: true })
@ApiHeader({ name: "X-Kiorly-Timestamp", required: true })
@ApiHeader({ name: "X-Kiorly-Nonce", required: true })
@ApiHeader({ name: "X-Kiorly-Signature", required: true })
export class MarketplaceLabEventsController {
  constructor(private readonly results: LabResultsService, private readonly external: LabExternalOrdersService) {}

  @Post("events")
  @HttpCode(200)
  @ApiOperation({ summary: "Kiorly relays a lab event about an electronic lab order (envelope: {type, eventId?, data})" })
  event(@Body() body: LabInboundEventDto) {
    return this.results.handleInbound(body);
  }

  @Post("external-uploads")
  @HttpCode(200)
  @ApiOperation({ summary: "Kiorly relays a patient's upload of an order from an outside doctor (PDF/JPEG/PNG, 5 MB). Stored UNVERIFIED; never sent to a lab from here. Idempotent per idempotencyKey" })
  externalUpload(@Body(new BoundedObjectPipe({ maxBytes: 8 * 1024 * 1024, maxDepth: 4, maxKeys: 100 })) body: Record<string, unknown>) {
    return this.external.uploadFromPatient(typeof body?.patientId === "string" ? body.patientId : "", body);
  }

  @Post("directory")
  @HttpCode(200)
  @ApiOperation({ summary: "Kiorly feed of laboratories a doctor may choose; `verifiedByKiorly` is set only here" })
  directory(@Body() body: LabDirectoryDto) {
    return this.results.upsertDirectory(body);
  }
}
