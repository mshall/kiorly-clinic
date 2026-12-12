import { Body, Controller, Delete, Get, Header, HttpCode, NotFoundException, Param, Patch, Post, Put, Query, Req, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator";
import { FeatureGuard, RequiresFeature } from "../feature-flags/feature-flags-public";
import { RequiresScope, ScopeGuard } from "../scope-of-practice/scope-of-practice-public";
import { BoundedObjectPipe } from "../common/bounded-json";
import { clientIpOf } from "../common/http-hardening";
import { LabOrdersService } from "./lab-orders.service";
import { LabResultsService } from "./lab-results.service";
import { AckCriticalDto, AdoptExternalOrderDto, AmendLabOrderDto, CancelLabOrderDto, ClaimCodeDto, CreateLabOrderDto, CreateTelehealthLabOrderDto, DuplicateCheckDto, IssueLabOrderDto, LabMappingDto, LinkFollowUpDto, RejectExternalOrderDto, ReviewResultDto, UpdateLabOrderDto, UpsertLabPolicyDto } from "./lab-orders.dto";
import { LabExternalOrdersService } from "./lab-external-orders.service";
import { LabIntakeGuard } from "./lab-intake.guard";
import { LabPolicyAdminService } from "./lab-policy-admin.service";
import { logRxAccess, RxVerifyRateLimitGuard, RxVerifyThrottle } from "./rx-verify-throttle";

/** L-P1-1 — electronic laboratory orders (Clinic). Static segments are declared before `:id`. */
@ApiTags("lab-orders")
@ApiBearerAuth("bearer")
@Controller("clinical/lab-orders")
@UseGuards(JwtAuthGuard, EntitlementGuard, FeatureGuard, ScopeGuard)
@RequiresEntitlement("mod_clinical")
export class LabOrdersController {
  constructor(
    private readonly orders: LabOrdersService,
    private readonly results: LabResultsService,
    private readonly policyAdmin: LabPolicyAdminService,
  ) {}

  @Get("catalogue")
  @ApiOperation({ summary: "Search the Clinic's service catalogue with its LOINC / lab-code mapping (mapped first)" })
  catalogue(@CurrentUser() user: JwtUser, @Query("q") q = "") {
    return this.orders.searchCatalogue(requireTenantId(user), q);
  }

  @Put("catalogue/:catalogItemId/mapping")
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Set the LOINC number / lab test code of a catalogue item (provenance MANUAL, audited)" })
  mapping(@CurrentUser() user: JwtUser, @Param("catalogItemId") id: string, @Body() body: LabMappingDto) {
    return this.orders.upsertMapping(requireTenantId(user), user.userId, id, body);
  }

  @Get("eligible-labs")
  @ApiOperation({ summary: "Laboratories the doctor may choose (verified by Kiorly). Empty = leave the choice to the patient" })
  eligibleLabs() {
    return this.orders.eligibleLabs();
  }

  @Post("duplicate-check")
  @HttpCode(200)
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Open orders of the same patient that already cover any of these tests" })
  duplicateCheck(@CurrentUser() user: JwtUser, @Body() body: DuplicateCheckDto) {
    return this.orders.duplicateCheck(requireTenantId(user), body.patientId, body.tests, body.excludeOrderId);
  }

  @Get("critical")
  @ApiOperation({ summary: "Critical lab alerts that passed the acknowledgement deadline (ids and level only, never values)" })
  critical(@CurrentUser() user: JwtUser, @Query("status") status?: "OPEN" | "ACKNOWLEDGED") {
    return this.results.listCritical(requireTenantId(user), user, status === "OPEN" || status === "ACKNOWLEDGED" ? status : undefined);
  }

  @Post("critical/:id/acknowledge")
  @HttpCode(200)
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "The doctor acknowledges a critical result (audited, idempotent)" })
  ackCritical(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: AckCriticalDto) {
    return this.results.acknowledgeCritical(requireTenantId(user), user, id, body.note);
  }

  @Get("patients/:patientId/results")
  @ApiOperation({ summary: "Received lab reports of a patient (withdrawn ones are kept and marked)" })
  patientResults(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    return this.results.patientResults(requireTenantId(user), patientId);
  }

  @Get("patients/:patientId/analytes")
  @ApiOperation({ summary: "Analytes with numeric history" })
  analytes(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    return this.results.analytes(requireTenantId(user), patientId);
  }

  @Get("patients/:patientId/trend")
  @ApiOperation({ summary: "Trend of one analyte; only values with the same unit and method share a series" })
  trend(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string, @Query("analyteKey") analyteKey: string) {
    return this.results.trend(requireTenantId(user), patientId, analyteKey ?? "");
  }

  @Post("results/:importId/review")
  @HttpCode(200)
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Record that the ordering doctor reviewed the current version of a received report (idempotent; sends ResultReviewed only when clinic.continuity_events is on)" })
  review(@CurrentUser() user: JwtUser, @Param("importId") importId: string, @Body() body: ReviewResultDto) {
    return this.results.markReviewed(requireTenantId(user), user, importId, body.outcomeCode);
  }

  @Post("results/:importId/follow-up")
  @HttpCode(200)
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Link a follow-up appointment (booked through the appointment API) to a received report" })
  followUp(@CurrentUser() user: JwtUser, @Param("importId") importId: string, @Body() body: LinkFollowUpDto) {
    return this.results.linkFollowUp(requireTenantId(user), user, importId, body.appointmentId);
  }

  @Get()
  @ApiOperation({ summary: "Lab orders (with lab-side status and result counts)" })
  list(@CurrentUser() user: JwtUser, @Query("patientId") patientId?: string, @Query("encounterId") encounterId?: string, @Query("status") status?: string) {
    return this.orders.listOrders(requireTenantId(user), { patientId, encounterId, status });
  }

  @Post()
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Create a DRAFT electronic lab order (tests from the catalogue; free text is allowed and flagged unmapped)" })
  create(@CurrentUser() user: JwtUser, @Body() body: CreateLabOrderDto) {
    return this.orders.createDraft(requireTenantId(user), user, body);
  }

  @Post("telehealth/:appointmentId")
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Draft a lab order from a video visit. Patient, clinic and encounter come from the visit; only the visit's doctor (or a supervisor) can order; issuing uses the same gate, consent, policy and snapshot as in person" })
  createFromTelehealth(@CurrentUser() user: JwtUser, @Param("appointmentId") appointmentId: string, @Body() body: CreateTelehealthLabOrderDto) {
    return this.orders.createTelehealthDraft(requireTenantId(user), user, appointmentId, body);
  }

  @Get("policy")
  @ApiOperation({ summary: "Restricted-test list in force for this organisation (platform rows read-only) and the prescriber gate mode (set by the platform)" })
  policy(@CurrentUser() user: JwtUser) {
    return this.policyAdmin.overview(requireTenantId(user));
  }

  @Post("policy")
  @ApiOperation({ summary: "Add an organisation rule to the restricted-test list (audited; ALLOW rules need the organisation owner and a reason)" })
  addPolicy(@CurrentUser() user: JwtUser, @Body() body: UpsertLabPolicyDto) {
    return this.policyAdmin.add(requireTenantId(user), user, body);
  }

  @Delete("policy/:ruleId")
  @HttpCode(200)
  @ApiOperation({ summary: "Switch off an organisation rule (kept for audit; switching off a BLOCK rule needs the organisation owner)" })
  removePolicy(@CurrentUser() user: JwtUser, @Param("ruleId") ruleId: string) {
    return this.policyAdmin.deactivate(requireTenantId(user), user, ruleId);
  }

  @Get(":id/pdf")
  @Header("Cache-Control", "no-store")
  @ApiProduces("application/pdf")
  @ApiOperation({ summary: "Printable order PDF of the issued snapshot: full SHA-256 and a verification QR. Platform attestation, never a legal signature" })
  async pdf(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    const r = await this.orders.pdf(requireTenantId(user), user, id);
    return new StreamableFile(r.pdf, { type: "application/pdf", disposition: `inline; filename="${r.filename}"` });
  }

  @Get(":id")
  @ApiOperation({ summary: "Order with its snapshot versions, received results and critical alerts" })
  one(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.orders.getOrder(requireTenantId(user), id);
  }

  @Patch(":id")
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Edit a draft (not yet issued)" })
  update(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: UpdateLabOrderDto) {
    return this.orders.updateDraft(requireTenantId(user), id, body);
  }

  @Post(":id/issue")
  @HttpCode(200)
  @RequiresScope("orders.lab_radiology")
  @RequiresFeature("clinic.lab_order_handoff")
  @ApiOperation({ summary: "Issue the order: verified prescriber, consent, policy and duplicate checks, immutable snapshot, LabOrderIssued on the outbox. Idempotent" })
  issue(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: IssueLabOrderDto) {
    return this.orders.issue(requireTenantId(user), user, id, { acknowledgeDuplicates: body?.acknowledgeDuplicates });
  }

  @Post(":id/amend")
  @HttpCode(200)
  @RequiresScope("orders.lab_radiology")
  @RequiresFeature("clinic.lab_order_handoff")
  @ApiOperation({ summary: "Amend an issued order: version N+1, version N superseded, its token revoked, LabOrderSuperseded + LabOrderIssued" })
  amend(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: AmendLabOrderDto) {
    return this.orders.amend(requireTenantId(user), user, id, body);
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Cancel an issued order: token revoked for real, LabOrderCancelled emitted. Idempotent" })
  cancel(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: CancelLabOrderDto) {
    return this.orders.cancel(requireTenantId(user), user, id, body);
  }

  @Post(":id/repeat")
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Repeat order: a new draft with the same tests (must be issued and pass every check)" })
  repeat(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.orders.repeat(requireTenantId(user), user, id);
  }
}

@ApiTags("public")
@Controller("public/lab-orders/verify")
@UseGuards(RxVerifyRateLimitGuard)
export class PublicLabOrderVerifyController {
  constructor(
    private readonly orders: LabOrdersService,
    private readonly throttle: RxVerifyThrottle,
  ) {}

  @Get(":token")
  @Header("Cache-Control", "no-store")
  @Header("X-Robots-Tag", "noindex")
  @Header("Referrer-Policy", "no-referrer")
  @ApiOperation({ summary: "Public verification of an issued lab order version (no auth; throttled; uniform 404; no more PHI than initials and test names)" })
  async verify(@Param("token") token: string, @Req() req: object) {
    const ip = clientIpOf(req);
    try {
      const r = await this.orders.verifyPublic(token);
      logRxAccess("verify", `LAB_${r.status}`, token, ip);
      return r;
    } catch (e) {
      if (e instanceof NotFoundException) {
        await this.throttle.recordMiss(ip);
        logRxAccess("verify", "LAB_NOT_FOUND", token, ip);
      }
      throw e;
    }
  }
}


/** Outside orders (patient upload, external doctor): review by Clinic staff. Always UNVERIFIED; nothing here reaches a lab. */
@ApiTags("lab-orders")
@ApiBearerAuth("bearer")
@Controller("clinical/external-lab-orders")
@UseGuards(JwtAuthGuard, EntitlementGuard, FeatureGuard, ScopeGuard)
@RequiresEntitlement("mod_clinical")
export class ExternalLabOrdersController {
  constructor(private readonly ext: LabExternalOrdersService) {}

  @Post("claim-codes")
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "A one-time code (shown once, 72 h by default) the patient gives an outside doctor so the doctor can send an order for them" })
  claim(@CurrentUser() user: JwtUser, @Body() body: ClaimCodeDto) {
    return this.ext.createClaimCode(requireTenantId(user), user, body.patientId, body.ttlHours);
  }

  @Get()
  @ApiOperation({ summary: "Outside orders received (always marked UNVERIFIED)" })
  list(@CurrentUser() user: JwtUser, @Query("status") status?: string, @Query("patientId") patientId?: string) {
    return this.ext.list(requireTenantId(user), { status, patientId });
  }

  @Get(":id")
  @ApiOperation({ summary: "One outside order" })
  one(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.ext.get(requireTenantId(user), id);
  }

  @Get(":id/document")
  @Header("Cache-Control", "no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @ApiOperation({ summary: "The file the patient uploaded (viewing is audited)" })
  async document(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    const d = await this.ext.document(requireTenantId(user), user, id);
    return new StreamableFile(d.stream, { type: d.mime, disposition: `attachment; filename="${d.filename}"` });
  }

  @Post(":id/reject")
  @HttpCode(200)
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Reject an outside order with a reason" })
  reject(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: RejectExternalOrderDto) {
    return this.ext.reject(requireTenantId(user), user, id, body.reason);
  }

  @Post(":id/adopt")
  @RequiresScope("orders.lab_radiology")
  @ApiOperation({ summary: "Take responsibility: makes a normal DRAFT lab order that must be issued by a verified doctor (gate, consent, policy and duplicates apply). Nothing is sent to a lab" })
  adopt(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: AdoptExternalOrderDto) {
    return this.ext.adopt(requireTenantId(user), user, id, body);
  }
}

/** Signed intake for an outside doctor. No login: HMAC partner key, one-time nonce, per-key and per-address rate limits, one-time patient code. Uniform 401. */
@ApiTags("public")
@Controller("public/lab-order-intake")
@UseGuards(LabIntakeGuard)
export class LabOrderIntakeController {
  constructor(private readonly ext: LabExternalOrdersService) {}

  @Post("orders")
  @HttpCode(201)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "An outside doctor sends a lab order for a patient who gave them a code. Stored UNVERIFIED; never forwarded to a lab by this call" })
  intake(@Req() req: { labIntakePartner?: import("./lab-external-intake").IntakePartner }, @Body(new BoundedObjectPipe({ maxBytes: 32 * 1024, maxDepth: 4, maxKeys: 100 })) body: Record<string, unknown>) {
    return this.ext.intakeFromDoctor(req.labIntakePartner!, body);
  }
}
