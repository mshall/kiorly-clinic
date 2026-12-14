import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { BusinessGrowthController, PublicBusinessGrowthController } from "./business-growth.controller";
import { BusinessGrowthService } from "./business-growth.service";

@Module({
  imports: [FeatureFlagsModule],
  controllers: [BusinessGrowthController, PublicBusinessGrowthController],
  providers: [BusinessGrowthService],
  exports: [BusinessGrowthService],
})
export class BusinessGrowthModule {}
