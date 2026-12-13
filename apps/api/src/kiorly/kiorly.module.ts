import { Module } from "@nestjs/common";
import { CreditsModule } from "../credits/credits.module";
import { MessagingModule } from "../messaging/messaging.module";
import { PatientsModule } from "../patients/patients.module";
import { CommissionChargeScheduler } from "./commission-charge.scheduler";
import { CommissionChargeService } from "./commission-charge.service";
import { CommissionDisputeService } from "./commission-dispute.service";
import { AttributionEvidenceService } from "./attribution-evidence.service";
import { CommissionDecisionsController } from "./commission-decisions.controller";
import { CommissionDecisionsService } from "./commission-decisions.service";
import { KiorexBillingChargesController } from "./kiorly-billing-charges.controller";
import { CommissionCollectionsController } from "./commission-collections.controller";
import { CommissionCollectionsService } from "./commission-collections.service";
import { MarketplaceCommissionService } from "./kiorly-commission.service";
import { PlatformCommissionDisputesController } from "./platform-commission-disputes.controller";
import { PlatformKiorexRatesController } from "./platform-kiorly-rates.controller";
import { PublicKiorexFeesController } from "./public-kiorly-fees.controller";

@Module({
  imports: [CreditsModule, MessagingModule, PatientsModule],
  controllers: [
    PlatformKiorexRatesController,
    PlatformCommissionDisputesController,
    PublicKiorexFeesController,
    KiorexBillingChargesController,
    CommissionCollectionsController,
    CommissionDecisionsController,
  ],
  providers: [CommissionCollectionsService, MarketplaceCommissionService, CommissionChargeService, CommissionDisputeService, CommissionChargeScheduler, AttributionEvidenceService, CommissionDecisionsService],
  exports: [CommissionCollectionsService, MarketplaceCommissionService, CommissionChargeService, CommissionDisputeService, AttributionEvidenceService, CommissionDecisionsService],
})
export class KiorexModule {}