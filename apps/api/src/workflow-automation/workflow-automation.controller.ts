import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { WORKFLOW_FLAG, WorkflowAutomationService } from "./workflow-automation.service";

class StartDto { eventId!: string; title!: string; dryRun?: boolean }

/** Workflow automation for the Clinic: reads always work; every write needs clinic.workflow_automation (OFF => 403 FEATURE_DISABLED). No patient data. */
@ApiTags("workflow-automation")
@ApiBearerAuth("bearer")
@Controller("automation")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class WorkflowAutomationController {
  constructor(private readonly svc: WorkflowAutomationService) {}
  @Get("status") status(@CurrentUser() u: JwtUser) { return this.svc.status(u); }
  @Get("executions") executions(@CurrentUser() u: JwtUser) { return this.svc.executions(u); }
  @Get("center") center(@CurrentUser() u: JwtUser) { return this.svc.center(u); }
  @Post("executions") @HttpCode(200) @RequiresFeature(WORKFLOW_FLAG)
  start(@CurrentUser() u: JwtUser, @Body() b: StartDto) { return this.svc.start(u, { eventId: String(b.eventId ?? ""), title: String(b.title ?? "").trim(), dryRun: b.dryRun === true }); }
  @Post("executions/:id/approve") @HttpCode(200) @RequiresFeature(WORKFLOW_FLAG)
  approve(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.svc.approve(u, id); }
  @Post("executions/:id/cancel") @HttpCode(200) @RequiresFeature(WORKFLOW_FLAG)
  cancel(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.svc.cancel(u, id); }
}
