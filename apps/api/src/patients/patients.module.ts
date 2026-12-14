import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { ComplianceModule } from "../compliance/compliance.module";
import { UserNavTabsModule } from "../user-nav-tabs/user-nav-tabs.module";
import { PatientsController } from "./patients.controller";
import { PatientProfileController } from "./patient-profile.controller";
import { PatientProfileService } from "./patient-profile.service";
import { PatientsService } from "./patients.service";
import { Patient360Service } from "./patient-360.service";
import { MessagingConsentService } from "./messaging-consent.service";
import { NewPatientService } from "./new-patient.service";
import { ProvisionalPatientService } from "./provisional-patient.service";
import { IdentityEventsService } from "../patient-identity/identity-events.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { PatientCreateIdempotencyService } from "./patient-create-idempotency.service";
import { MarketplaceAcquisitionService } from "./marketplace-acquisition.service";
import { AcquisitionInviteService } from "./acquisition-invite.service";
import { AcquisitionInviteController } from "./acquisition-invite.controller";
import { MpiLineageService } from "./mpi-lineage.service";

@Module({
  imports: [AuditModule, ComplianceModule, UserNavTabsModule],
  controllers: [PatientsController, PatientProfileController, AcquisitionInviteController],
  providers: [
    PatientsService,
    Patient360Service,
    MessagingConsentService,
    NewPatientService,
    ProvisionalPatientService,
    PatientCreateIdempotencyService,
    PatientProfileService,
    MarketplaceAcquisitionService,
    AcquisitionInviteService,
    MpiLineageService,
    // Identity events for profile edits and merges. OutboxEventService is Prisma-only and provided here (MessagingModule imports this module).
    IdentityEventsService,
    OutboxEventService,
  ],
  exports: [
    PatientsService,
    Patient360Service,
    MessagingConsentService,
    NewPatientService,
    ProvisionalPatientService,
    PatientCreateIdempotencyService,
    MpiLineageService,
  ],
})
export class PatientsModule {}
