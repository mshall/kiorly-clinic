import { Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { buildRecallQueue, type FollowUpItem } from "./recall-queue";

/**
 * V6: clinician-approved recall queue (pure ordering). Flag clinic.ops_depth_v4.
 * Never invents follow-ups; client supplies already-approved items (or a future DB feed).
 */
@ApiTags("appointments")
@ApiBearerAuth("bearer")
@Controller("appointments/recall-queue")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class RecallQueueController {
  @Post("preview")
  @HttpCode(200)
  @RequiresFeature("clinic.ops_depth_v4")
  @ApiOperation({ summary: "Order clinician-approved follow-ups into a contact queue (no side effects)" })
  preview(@CurrentUser() user: JwtUser, @Body() body: { items: FollowUpItem[]; now?: string }) {
    requireTenantId(user);
    const now = body.now ? new Date(body.now) : new Date();
    const items = (body.items ?? []).map((it) => ({
      ...it,
      dueOn: it.dueOn ? new Date(it.dueOn as unknown as string) : null,
      lastAttemptAt: it.lastAttemptAt ? new Date(it.lastAttemptAt as unknown as string) : null,
    }));
    return buildRecallQueue(items, now);
  }
}
