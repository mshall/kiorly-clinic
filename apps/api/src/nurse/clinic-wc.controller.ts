import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { DataRequestBodyDto, DataRequestMoveBodyDto, EligibilityBodyDto, FormApproveBodyDto, FormClinicSubmitBodyDto, FormLinkBodyDto, FormPublicSubmitBodyDto, FormTemplateBodyDto, InsuranceEstimateBodyDto, PreauthBodyDto, PreauthMoveBodyDto, SurveyLinkBodyDto, TicketMoveBodyDto } from "./nurse-wc.controller.dto";
import { WcFormsService } from "./wc-forms.service";
import { WcInsuranceService } from "./wc-insurance.service";
import { assertAgencyManager } from "./wc-nurse-scope";
import { WcSharedRowsService } from "./wc-shared-rows.service";

/**
 * FC-WC (founder, 4 Dec 2026, contracts 1.62.0): the shared rows opened to every clinic, on the same service as the Nurse and Physio side.
 * S08 quality (answers arrive from the Kiorly survey page; low scores open complaints), S12 credential expiry alerts, S19 patient data requests,
 * S06 insurance (eligibility, pre-authorisation, share estimate, denials) next to the existing payer register.
 * New routes only: no existing Clinic screen or route changes.
 */
@ApiTags("clinic-quality")
@ApiBearerAuth("bearer")
@Controller("clinic/wc")
@UseGuards(JwtAuthGuard)
export class ClinicWcController {
  constructor(private readonly shared: WcSharedRowsService, private readonly insurance: WcInsuranceService, private readonly forms: WcFormsService) {}

  @Get("feedback/summary")
  @ApiOperation({ summary: "S08: quality dashboard (NPS, satisfaction, open complaints) for the last 90 days" })
  feedbackSummary(@CurrentUser() u: JwtUser) {
    assertAgencyManager(u, "see patient feedback");
    return this.shared.feedbackSummary(requireTenantId(u));
  }

  @Post("feedback/:id/ticket")
  @HttpCode(200)
  ticketMove(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: TicketMoveBodyDto) {
    return this.shared.ticketMove(requireTenantId(u), u, id, b.to, b.note);
  }

  @Post("visits/:appointmentId/survey-link")
  @HttpCode(200)
  @ApiOperation({ summary: "S08: signed link to the shared Kiorly survey page for a finished visit (sent by the Kiorly hub; nothing is sent here)" })
  surveyLink(@CurrentUser() u: JwtUser, @Param("appointmentId") id: string, @Body() b: SurveyLinkBodyDto) {
    assertAgencyManager(u, "create survey links");
    return this.shared.surveyLink(requireTenantId(u), id, { locale: b?.locale });
  }

  @Get("feedback/invitable")
  @ApiOperation({ summary: "S08: finished visits of the last 7 days that can be invited to the Kiorly review form" })
  invitable(@CurrentUser() u: JwtUser) {
    return this.shared.invitable(requireTenantId(u));
  }

  @Post("visits/:appointmentId/feedback-invite")
  @HttpCode(200)
  @ApiOperation({ summary: "S08: invite the patient of a finished visit to the Kiorly review form (REVIEW_INVITATION with the sv1 link through the hub), once per visit" })
  feedbackInvite(@CurrentUser() u: JwtUser, @Param("appointmentId") id: string, @Body() b: SurveyLinkBodyDto) {
    return this.shared.feedbackInvite(requireTenantId(u), u, id, { locale: b?.locale });
  }

  @Get("credentials/alerts")
  credentialAlerts(@CurrentUser() u: JwtUser) {
    return this.shared.credentialAlerts(requireTenantId(u), u);
  }

  @Post("data-requests")
  dataRequest(@CurrentUser() u: JwtUser, @Body() b: DataRequestBodyDto) {
    assertAgencyManager(u, "log patient data requests");
    return this.shared.dataRequestReceive(requireTenantId(u), u, b);
  }

  @Post("data-requests/:id/move")
  @HttpCode(200)
  dataRequestMove(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: DataRequestMoveBodyDto) {
    assertAgencyManager(u, "handle patient data requests");
    return this.shared.dataRequestMove(requireTenantId(u), u, id, b);
  }

  @Get("data-requests")
  dataRequests(@CurrentUser() u: JwtUser) {
    assertAgencyManager(u, "see patient data requests");
    return this.shared.dataRequests(requireTenantId(u));
  }

  // S06 insurance (MANUAL or MOCK payers; REAL refused)
  @Post("insurance/eligibility")
  @ApiOperation({ summary: "S06: record a payer's eligibility answer (MANUAL) or ask the mock payer (MOCK, never in production)" })
  eligibility(@CurrentUser() u: JwtUser, @Body() b: EligibilityBodyDto) {
    return this.insurance.eligibilityRecord(requireTenantId(u), u, b);
  }

  @Get("insurance/patients/:patientId/eligibility")
  eligibilityList(@CurrentUser() u: JwtUser, @Param("patientId") patientId: string) {
    return this.insurance.eligibilityList(requireTenantId(u), patientId);
  }

  @Post("insurance/estimate")
  @HttpCode(200)
  @ApiOperation({ summary: "S06: payer and patient share for a service from the contracted price and the latest usable eligibility answer (read only)" })
  estimate(@CurrentUser() u: JwtUser, @Body() b: InsuranceEstimateBodyDto) {
    return this.insurance.estimate(requireTenantId(u), b);
  }

  @Post("insurance/preauths")
  preauth(@CurrentUser() u: JwtUser, @Body() b: PreauthBodyDto) {
    return this.insurance.preauthCreate(requireTenantId(u), u, b);
  }

  @Post("insurance/preauths/:id/move")
  @HttpCode(200)
  preauthMove(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: PreauthMoveBodyDto) {
    return this.insurance.preauthMove(requireTenantId(u), u, id, b);
  }

  @Get("insurance/preauths")
  preauths(@CurrentUser() u: JwtUser, @Query("patientId") patientId?: string) {
    return this.insurance.preauthList(requireTenantId(u), patientId);
  }

  @Get("insurance/denials")
  @ApiOperation({ summary: "S06: rejected claims by reason, partial approvals, short payments and what payers still owe, over the existing claim lines (read only)" })
  denials(@CurrentUser() u: JwtUser, @Query("from") from?: string, @Query("to") to?: string) {
    assertAgencyManager(u, "see insurance denials");
    return this.insurance.denials(requireTenantId(u), { from, to });
  }

  // S03 digital forms
  @Get("forms/templates")
  formTemplates(@CurrentUser() u: JwtUser) {
    return this.forms.templates(requireTenantId(u));
  }

  @Post("forms/templates")
  @ApiOperation({ summary: "S03: a new form or a new draft version (managers); questions in English and Arabic" })
  saveForm(@CurrentUser() u: JwtUser, @Body() b: FormTemplateBodyDto) {
    return this.forms.saveTemplate(requireTenantId(u), u, b);
  }

  @Post("forms/templates/:id/approve")
  @HttpCode(200)
  @ApiOperation({ summary: "S03: approve a draft (managers); consent wording needs the legal review reference (409 LEGAL_REVIEW_REQUIRED)" })
  approveForm(@CurrentUser() u: JwtUser, @Param("id") id: string, @Body() b: FormApproveBodyDto) {
    return this.forms.approveTemplate(requireTenantId(u), u, id, b);
  }

  @Post("forms/submissions")
  @ApiOperation({ summary: "S03: the patient fills and signs an approved form on a clinic tablet (409 FORM_CHANGED when the wording moved)" })
  submitForm(@CurrentUser() u: JwtUser, @Body() b: FormClinicSubmitBodyDto) {
    return this.forms.submitAtClinic(requireTenantId(u), u, b);
  }

  @Get("forms/patients/:patientId")
  patientForms(@CurrentUser() u: JwtUser, @Param("patientId") patientId: string) {
    return this.forms.patientSubmissions(requireTenantId(u), patientId);
  }

  @Post("forms/links")
  @ApiOperation({ summary: "S03: a one-use link for the patient to fill an approved form at home (7 days)" })
  formLink(@CurrentUser() u: JwtUser, @Body() b: FormLinkBodyDto) {
    return this.forms.createLink(requireTenantId(u), u, b);
  }
}

/** S03 home link: no sign-in; hashed one-use token; the page shows the clinic's name and the form, never patient data. */
@ApiTags("public")
@Controller("public/forms")
export class PublicFormsController {
  constructor(private readonly forms: WcFormsService) {}

  @Get(":token")
  form(@Param("token") token: string) {
    return this.forms.publicForm(token);
  }

  @Post(":token")
  @HttpCode(200)
  submit(@Param("token") token: string, @Body() b: FormPublicSubmitBodyDto) {
    return this.forms.publicSubmit(token, b);
  }
}
