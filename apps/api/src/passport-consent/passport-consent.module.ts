import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { PassportIdentityModule } from "../passport-identity/passport-identity.module";
import { PassportConsentController } from "./passport-consent.controller";
import { PassportConsentService } from "./passport-consent.service";
import { PassportFamilyService } from "./passport-family.service";
import { PassportVaultService } from "./passport-vault.service";

@Module({
  imports: [FeatureFlagsModule, PassportIdentityModule],
  controllers: [PassportConsentController],
  providers: [PassportFamilyService, PassportConsentService, PassportVaultService],
  exports: [PassportConsentService, PassportFamilyService, PassportVaultService],
})
export class PassportConsentModule {}
