import { Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { InboundDeadLetterService, inboundDlqEnabled } from "./inbound-dead-letter.service";
import { InboundInboxService, inboxRunnerEnabled } from "./inbound-inbox.service";
import { LabResultsService, type LabInboundBody } from "./lab-results.service";

/**
 * E46: dead-letter view and controlled replay of inbound events for the caller's own organisation.
 * Off (404) when INBOUND_DLQ_ENABLED=false or the PHI cipher key is absent (it is ON by default otherwise), unless INBOUND_INBOX_RUNNER=true (G-P1-05, shared runner records); organisation administrators only;
 * every replay is audited and scoped to the caller's organisation.
 */
@ApiTags("admin")
@ApiBearerAuth("bearer")
@Controller("admin/inbound-events")
@UseGuards(JwtAuthGuard)
export class InboundEventsController {
  constructor(private readonly dlq: InboundDeadLetterService, private readonly results: LabResultsService, private readonly inbox: InboundInboxService) {}

  private gate() {
    if (!inboundDlqEnabled() && !inboxRunnerEnabled()) throw new NotFoundException();
  }

  @Get()
  @ApiOperation({ summary: "E46: failed and dead-lettered inbound events of this organisation (state FAILED | DEAD)" })
  list(@CurrentUser() user: JwtUser, @Query("state") state?: string, @Query("limit") limit?: string) {
    this.gate();
    if (inboxRunnerEnabled()) return this.inbox.list(user, this.dlq, state, limit ? Number(limit) : 50); // G-P1-05 shared inbox runner
    return this.dlq.list(user, state, limit ? Number(limit) : 50);
  }

  @Post(":id/replay")
  @ApiOperation({ summary: "E46: replay one FAILED or DEAD inbound event through the normal handler (administrators only, audited)" })
  replay(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    this.gate();
    if (inboxRunnerEnabled()) return this.inbox.replay(user, this.dlq, id);
    return this.dlq.replay(user, id, (envelope) => this.results.handleInbound(envelope as LabInboundBody));
  }
}
