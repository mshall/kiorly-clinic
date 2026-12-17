import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { PassportV2G2Controller } from "./passport-v2-g2.controller";
import { PassportV2G2Service } from "./passport-v2-g2.service";
import { PassportV2G2ChangesService } from "./passport-v2-g2-changes.service";
import { PassportV2G2PatientService } from "./passport-v2-g2-360.service";
import { PassportV2G2RelationshipsService } from "./passport-v2-g2-relationships.service";

@Module({ imports: [FeatureFlagsModule], controllers: [PassportV2G2Controller], providers: [PassportV2G2Service, PassportV2G2RelationshipsService, PassportV2G2PatientService, PassportV2G2ChangesService], exports: [PassportV2G2Service, PassportV2G2RelationshipsService] })
export class PassportV2G2Module {}
