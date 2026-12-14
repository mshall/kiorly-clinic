import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { EnterpriseInteropController } from "./enterprise-interop.controller";
import { EnterpriseInteropService } from "./enterprise-interop.service";
@Module({ imports: [FeatureFlagsModule], controllers: [EnterpriseInteropController], providers: [EnterpriseInteropService] })
export class EnterpriseInteropModule {}
