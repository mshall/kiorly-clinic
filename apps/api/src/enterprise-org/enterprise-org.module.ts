import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { EntitlementsModule } from "../entitlements/entitlements.module";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { EnterpriseOrgController } from "./enterprise-org.controller";
import { EnterpriseOrgService } from "./enterprise-org.service";

@Module({
  imports: [FeatureFlagsModule, EntitlementsModule, AuditModule],
  controllers: [EnterpriseOrgController],
  providers: [EnterpriseOrgService],
  exports: [EnterpriseOrgService],
})
export class EnterpriseOrgModule {}
