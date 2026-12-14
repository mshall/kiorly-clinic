import { Module } from "@nestjs/common";
import { PatientsModule } from "../patients/patients.module";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { EnterpriseMpiController } from "./enterprise-mpi.controller";
import { EnterpriseMpiService } from "./enterprise-mpi.service";

@Module({
  imports: [PatientsModule, FeatureFlagsModule],
  controllers: [EnterpriseMpiController],
  providers: [EnterpriseMpiService],
  exports: [EnterpriseMpiService],
})
export class EnterpriseMpiModule {}
