import { Module } from "@nestjs/common";
import { AuditModule } from "../../audit/audit.module";
import { ClinicOnboardingWorkflowService } from "./clinic-onboarding-workflow.service";
import { ProviderApplicationPort, providerApplicationPortFromEnv } from "./provider-application.port";

/** Wave 3: the onboarding workflow on its own, so verification (PRVER) and onboarding (ON-04) both use it without importing each other. */
@Module({
  imports: [AuditModule],
  // the application port is LIVE only when configured (KIORLY_PROVIDER_APPLICATIONS_MODE=live); MOCK for tests and development
  providers: [ClinicOnboardingWorkflowService, { provide: ProviderApplicationPort, useFactory: () => providerApplicationPortFromEnv() }],
  exports: [ClinicOnboardingWorkflowService],
})
export class OnboardingWorkflowModule {}
