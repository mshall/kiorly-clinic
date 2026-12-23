import { Module } from "@nestjs/common";
import { MarketplaceQueueEstimateService } from "./marketplace-queue-estimate.service";
import { AuditModule } from "../audit/audit.module";
import { AppointmentsModule } from "../appointments/appointments.module";
import { ComplianceModule } from "../compliance/compliance.module";
import { PatientsModule } from "../patients/patients.module";
import { CreditsModule } from "../credits/credits.module";
import { BillingPlatformModule } from "../billing-platform/billing-platform.module";
import { BillingModule } from "../billing/billing.module";
import { IntegrationsModule } from "../integrations/integrations.module";
import { SchedulingModule } from "../scheduling/scheduling.module";
import { MessagingModule } from "../messaging/messaging.module";
import { PushModule } from "../push/push.module";
import { StorageModule } from "../storage/storage.module";
import { MarketplaceAccessService } from "./marketplace-access.service";
import { MarketplaceApiService } from "./marketplace-api.service";
import { MarketplaceAuthGuard } from "./marketplace-auth.guard";
import { MarketplaceController } from "./marketplace.controller";
import { DirectSiteController } from "./direct-site.controller";
import { DirectSiteAuthGuard } from "./direct-site-auth.guard";
import { DirectSiteClientService } from "./direct-site-client.service";
import { DirectSiteService } from "./direct-site.service";
import { DirectSiteBusyInterceptor } from "./direct-site-busy.interceptor";
import { MarketplaceListingService } from "./marketplace-listing.service";
import { MarketplaceOrgController } from "./marketplace-org.controller";
import { MarketplaceListingsProfileController } from "./marketplace-listings-profile.controller";
import { MarketplaceProviderProfileService } from "./marketplace-provider-profile.service";
import { PlatformIntegrationClientService } from "./platform-integration-client.service";
import { MarketplaceClientBootstrapService } from "./marketplace-client-bootstrap.service";
import { SlotHoldService } from "./slot-hold.service";
import { MarketplaceBookingService } from "./marketplace-booking.service";
import { MarketplacePatientIntakeService } from "./marketplace-patient-intake.service";
import { SlotHoldExpiryScheduler } from "./slot-hold-expiry.scheduler";
import { KiorlySettingsController } from "./kiorly-settings.controller";
import { MarketplaceSettingsService } from "./kiorly-settings.service";
import { MarketplaceReviewsService } from "./kiorly-reviews.service";
import { ClinicBookingPageService } from "./clinic-booking-page.service";
import { MarketplaceOverviewService } from "./kiorly-overview.service";
import { PublicBookingPageController } from "./public-booking-page.controller";
import { HomeVisitsModule } from "../home-visits/home-visits.module";
import { NurseModule } from "../nurse/nurse.module";
import { VerticalV1Controller } from "../nurse/vertical-v1.controller.contract";
import { VerticalV1Service } from "../nurse/vertical-v1.service";
import { WcSharedRowsService } from "../nurse/wc-shared-rows.service";
import { RecordShareModule } from "./record-share.module";
import { LabOrdersModule } from "../clinical/lab-orders.module";
import { ErxNoticesModule } from "../clinical/erx-notices.module";
import { MarketplaceErxEventsController } from "../clinical/erx-notices.controller.contract";
import { MarketplaceLabEventsController } from "./marketplace-lab-events.controller";
import { SlotCapacityService } from "./slot-capacity.service";
import { MarketplaceWaitlistService } from "./marketplace-waitlist.service";
import { KiorlyImportController } from "./kiorly-import.controller";
import { MarketplaceImportService } from "./kiorly-import.service";
import { KiorlyModule } from "../kiorly/kiorly.module";
import { ProviderLinkCoreModule } from "../growth/provider-links/provider-link-core.module";
import { VerificationCoreModule } from "../growth/provider-marketing/verification-core.module";
import { MarketplaceProviderVerificationController } from "./marketplace-provider-verification.controller";
import { MarketplaceReferralLinksController } from "./marketplace-referral-links.controller";
import { MarketplaceStaffPhoneMatchController } from "./marketplace-staff-phone-match.controller";
import { StaffPhoneMatchService } from "../growth/staff-phone-match.service";
import { KiorlyConnectController } from "./kiorly-connect.controller";
import { MarketplaceConnectService } from "./kiorly-connect.service";
import { KiorlyFrontDoorController } from "./kiorly-front-door.controller";
import { MarketplaceFrontDoorService } from "./kiorly-front-door.service";
import { KiorlyConnectionController } from "./kiorly-connection.controller";
import { KiorlyAdminMarketsController } from "./kiorly-admin-markets.controller";
import { KiorlyAdminPlansController } from "./kiorly-admin-plans.controller";
import { BillingProjectionController } from "./billing-projection.controller";
import { BillingProjectionService } from "./billing-projection.service";
import { AdoptionSignalsController } from "./adoption-signals.controller";
import { AdoptionSignalsService } from "./adoption-signals.service";
import { MarketsModule } from "../markets/markets.module";
import { PlansModule } from "../plans/plans.module";
import { PromotionsModule } from "../promotions/promotions.module";
import { PromotionsMarketplaceController } from "../promotions/promotions-marketplace.controller";

@Module({
  imports: [
    PlansModule,
    IntegrationsModule,
    SchedulingModule,
    MessagingModule,
    PushModule,
    AuditModule,
    StorageModule,
    AppointmentsModule,
    ComplianceModule,
    PatientsModule,
    BillingPlatformModule,
    CreditsModule,
    PromotionsModule,
    BillingModule,
    RecordShareModule,
    LabOrdersModule,
    ErxNoticesModule,
    KiorlyModule,
    MarketsModule,
    ProviderLinkCoreModule,
    VerificationCoreModule,
    NurseModule,
    // HVBK01/03: the @Optional() HomeVisitService must really be injected, otherwise every Kiorly HOME slot/hold/booking answers 400 "Home visits are not available"
    HomeVisitsModule,
  ],
  controllers: [
    VerticalV1Controller,
    MarketplaceController,
    DirectSiteController,
    MarketplaceLabEventsController,
    MarketplaceErxEventsController,
    MarketplaceReferralLinksController,
    MarketplaceStaffPhoneMatchController,
    MarketplaceProviderVerificationController,
    MarketplaceOrgController,
    MarketplaceListingsProfileController,
    KiorlySettingsController,
    PublicBookingPageController,
    KiorlyImportController,
    KiorlyConnectController,
    KiorlyFrontDoorController,
    KiorlyConnectionController,
    KiorlyAdminMarketsController,
    KiorlyAdminPlansController,
    BillingProjectionController,
    AdoptionSignalsController,
    PromotionsMarketplaceController,
  ],
  providers: [
    BillingProjectionService,
    AdoptionSignalsService,
    VerticalV1Service,
    MarketplaceQueueEstimateService,
    WcSharedRowsService,
    StaffPhoneMatchService,
    MarketplaceSettingsService,
    MarketplaceReviewsService,
    ClinicBookingPageService,
    MarketplaceOverviewService,
    PlatformIntegrationClientService,
    MarketplaceClientBootstrapService,
    MarketplaceAuthGuard,
    DirectSiteAuthGuard,
    DirectSiteClientService,
    DirectSiteService,
    DirectSiteBusyInterceptor,
    MarketplaceAccessService,
    MarketplaceListingService,
    MarketplaceApiService,
    MarketplaceProviderProfileService,
    SlotHoldService,
    MarketplacePatientIntakeService,
    MarketplaceBookingService,
    SlotHoldExpiryScheduler,
    SlotCapacityService,
    MarketplaceWaitlistService,
    MarketplaceImportService,
    MarketplaceConnectService,
    MarketplaceFrontDoorService,
  ],
  exports: [MarketplaceListingService, PlatformIntegrationClientService, MarketplaceProviderProfileService, ClinicBookingPageService],
})
export class MarketplaceModule {}