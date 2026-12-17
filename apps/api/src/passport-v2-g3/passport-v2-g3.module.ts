import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { CardsService } from "./cards.service";
import { EntitlementService } from "./entitlement.service";
import { PassportV2G3Controller, PublicQrController } from "./passport-v2-g3.controller";
import { QrService } from "./qr.service";
import { ReceiptService } from "./receipt.service";

@Module({
  imports: [FeatureFlagsModule],
  controllers: [PassportV2G3Controller, PublicQrController],
  providers: [QrService, ReceiptService, EntitlementService, CardsService],
  exports: [QrService, ReceiptService, EntitlementService, CardsService],
})
export class PassportV2G3Module {}
