import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { PassportV2G2Controller } from "./passport-v2-g2.controller";
import { PassportV2G2Service } from "./passport-v2-g2.service";

@Module({ imports: [FeatureFlagsModule], controllers: [PassportV2G2Controller], providers: [PassportV2G2Service], exports: [PassportV2G2Service] })
export class PassportV2G2Module {}
