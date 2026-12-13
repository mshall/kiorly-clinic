import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { IdentityRateLimiter } from "../patient-identity/identity-rate-limiter.service";
import { PatientIdentityModule } from "../patient-identity/patient-identity.module";
import { PatientsModule } from "../patients/patients.module";
import { UserNavTabsModule } from "../user-nav-tabs/user-nav-tabs.module";
import { EmergencyController } from "./emergency.controller";
import { EmergencyService } from "./emergency.service";
import { MARKETPLACE_PASSPORT_CLIENT, passportClientFromEnv } from "./kiorly-passport.client";
import { KioskController } from "./kiosk.controller";
import { KioskPublicController } from "./kiosk-public.controller";
import { KioskService } from "./kiosk.service";
import { OfflineDraftsController } from "./offline-drafts.controller";
import { OfflineDraftsService } from "./offline-drafts.service";
import { PassportController } from "./passport.controller";
import { PassportService } from "./passport.service";

/** Patient onboarding, phase 1: Health Passport scan, self-service kiosk, offline drafts, emergency patients. See Docs/PATIENT_IDENTITY_CLINIC_PHASE1.md. */
@Module({
  imports: [AuditModule, FeatureFlagsModule, PatientIdentityModule, PatientsModule, UserNavTabsModule],
  controllers: [PassportController, KioskController, KioskPublicController, OfflineDraftsController, EmergencyController],
  providers: [
    IdentityRateLimiter,
    PassportService,
    KioskService,
    OfflineDraftsService,
    EmergencyService,
    { provide: MARKETPLACE_PASSPORT_CLIENT, useFactory: () => passportClientFromEnv() },
  ],
})
export class PatientOnboardingModule {}
