import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { SchedulingModule } from "../scheduling/scheduling.module";
import { PassportPortalController, PublicPassportPortalController } from "./passport-portal.controller";
import { PassportPortalService } from "./passport-portal.service";

@Module({
  imports: [FeatureFlagsModule, SchedulingModule],
  controllers: [PassportPortalController, PublicPassportPortalController],
  providers: [PassportPortalService],
  exports: [PassportPortalService],
})
export class PassportPortalModule {}
