import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { DeskAssistController } from "./desk-assist.controller";
import { DeskAssistService } from "./desk-assist.service";

/** V5.1 receptionist family, staff side. Kiosk-side logic lives in kiosk-assist.ts and is served by the patient-onboarding module. */
@Module({ imports: [FeatureFlagsModule], controllers: [DeskAssistController], providers: [DeskAssistService] })
export class ReceptionistModule {}
