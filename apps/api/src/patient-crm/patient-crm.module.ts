import { Module } from "@nestjs/common";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { PatientCrmController } from "./patient-crm.controller";
import { PatientCrmService } from "./patient-crm.service";

@Module({
  imports: [FeatureFlagsModule, EntitlementsModule],
  controllers: [PatientCrmController],
  providers: [PatientCrmService],
  exports: [PatientCrmService],
})
export class PatientCrmModule {}