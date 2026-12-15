import { Body, Controller, Get, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PlanKey } from "@prisma/client";
import { IsEnum, IsOptional } from "class-validator";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { FreeForeverService } from "./free-forever.service";
import { FREE_FOREVER_FLAG } from "./free-forever.plan";

class UpgradeIntentBodyDto {
  @IsOptional()
  @IsEnum(PlanKey)
  targetPlan?: PlanKey;
}

@ApiTags("free-forever")
@ApiBearerAuth("bearer")
@Controller("free-forever")
@UseGuards(JwtAuthGuard, FeatureGuard)
@RequiresFeature(FREE_FOREVER_FLAG)
export class FreeForeverController {
  constructor(private readonly svc: FreeForeverService) {}

  @Get("plan")
  @ApiOperation({ summary: "Free Forever plan definition (limits and modules as data)" })
  plan() {
    return this.svc.plan();
  }

  @Get("status")
  @ApiOperation({ summary: "Usage against the Free Forever limits and upgrade recommendation (counts only)" })
  status(@CurrentUser() user: JwtUser) {
    return this.svc.status(user);
  }

  @Get("downgrade-preview")
  @ApiOperation({ summary: "What becomes read-only on a move to Free Forever (nothing is deleted)" })
  downgradePreview(@CurrentUser() user: JwtUser) {
    return this.svc.downgradePreview(user);
  }

  @Post("enrol")
  @HttpCode(200)
  @ApiOperation({ summary: "Move the organisation onto Free Forever (never deletes data)" })
  enrol(@CurrentUser() user: JwtUser) {
    return this.svc.enrol(user);
  }

  @Post("upgrade-intent")
  @HttpCode(200)
  @ApiOperation({ summary: "Record an upgrade intent. No payment, no charge, no card step." })
  upgradeIntent(@CurrentUser() user: JwtUser, @Body() body: UpgradeIntentBodyDto) {
    return this.svc.createUpgradeIntent(user, body.targetPlan);
  }
}
