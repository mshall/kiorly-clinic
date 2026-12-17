import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { PassportIdentityController } from "./passport-identity.controller";
import { PassportIdentityService } from "./passport-identity.service";

@Module({
  imports: [FeatureFlagsModule],
  controllers: [PassportIdentityController],
  providers: [PassportIdentityService],
  exports: [PassportIdentityService],
})
export class PassportIdentityModule {}
