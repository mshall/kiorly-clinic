import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { RecordShareModule } from "../marketplace/record-share.module";
import { MessagingModule } from "../messaging/messaging.module";
import { ExternalLabOrdersController, LabOrderIntakeController, LabOrdersController, PublicLabOrderVerifyController } from "./lab-orders.controller";
import { LabExternalOrdersService } from "./lab-external-orders.service";
import { LabIntakeGuard } from "./lab-intake.guard";
import { LabPolicyAdminService } from "./lab-policy-admin.service";
import { LabOrdersService } from "./lab-orders.service";
import { MarketplaceLabOrderSync } from "./kiorly-lab-order-sync";
import { InboundDeadLetterRetentionScheduler, InboundDeadLetterService } from "./inbound-dead-letter.service";
import { InboundInboxService } from "./inbound-inbox.service";
import { InboundEventsController } from "./inbound-events.controller";
import { LabResultsService } from "./lab-results.service";
import { RxVerifyRateLimitGuard, RxVerifyThrottle } from "./rx-verify-throttle";

/** L-P1-1 electronic laboratory orders. A separate module (like RxShareModule) so MarketplaceModule can import it for the inbound lab events without a cycle. */
@Module({
  imports: [AuditModule, MessagingModule, RecordShareModule],
  controllers: [ExternalLabOrdersController, LabOrdersController, LabOrderIntakeController, PublicLabOrderVerifyController, InboundEventsController],
  providers: [InboundDeadLetterService, InboundDeadLetterRetentionScheduler, InboundInboxService, LabOrdersService, MarketplaceLabOrderSync, LabResultsService, LabExternalOrdersService, LabPolicyAdminService, LabIntakeGuard, RxVerifyThrottle, RxVerifyRateLimitGuard],
  exports: [InboundDeadLetterService, InboundInboxService, LabOrdersService, LabResultsService, LabExternalOrdersService],
})
export class LabOrdersModule {}
