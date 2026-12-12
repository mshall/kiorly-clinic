import { Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { EntitlementGuard } from "../entitlements/entitlement.guard.contract";
import { RequiresEntitlement } from "../entitlements/requires-entitlement.decorator.contract";
import { DeskAssistService } from "./desk-assist.service";
import { CheckInPlanDto, DocumentIntakeDto, RegistrationPlanDto } from "./desk-assist.dto";

@ApiTags("receptionist")
@ApiBearerAuth("bearer")
@Controller("receptionist")
@UseGuards(JwtAuthGuard, EntitlementGuard)
@RequiresEntitlement("mod_front_desk")
export class DeskAssistController {
  constructor(private readonly svc: DeskAssistService) {}

  @Post("check-in/plan") @HttpCode(200)
  @ApiOperation({ summary: "V5.1 (OFF by default): what staff should do for this arrival (check in, or send to a staffed desk and why). Read-only; it does not check anyone in." })
  checkInPlan(@CurrentUser() u: JwtUser, @Body() b: CheckInPlanDto) { return this.svc.checkInPlan(requireTenantId(u), u, b); }

  @Post("registration/plan") @HttpCode(200)
  @ApiOperation({ summary: "V5.1 (OFF by default): zero-touch registration route (bind existing, create provisional, escalate identity case, collect missing). Never merges, never creates, never needs a marketplace account." })
  registrationPlan(@CurrentUser() u: JwtUser, @Body() b: RegistrationPlanDto) { return this.svc.registrationPlan(requireTenantId(u), u, b); }

  @Post("documents/intake") @HttpCode(200)
  @ApiOperation({ summary: "V5.1 (OFF by default): document intake metadata through the safety pipeline. Without a configured scanner and extractor it routes to manual review; never posts or submits anything." })
  documentIntake(@CurrentUser() u: JwtUser, @Body() b: DocumentIntakeDto) { return this.svc.documentIntake(requireTenantId(u), u, b); }
}
