import { Module } from "@nestjs/common";
import { MarketplaceModule } from "../marketplace/marketplace.module";
import { DirectSiteAuthGuard } from "./direct-site-auth.guard";
import { DirectSiteBusyInterceptor } from "./direct-site-busy.interceptor";
import { DirectSiteClientService } from "./direct-site-client.service";
import { DirectSiteController } from "./direct-site.controller";
import { DirectSiteService } from "./direct-site.service";

/** W104 direct provider-site booking API (`/direct/v1`). Its own module; it consumes the marketplace slot, hold and booking SERVICES through their public surface. */
@Module({
  imports: [MarketplaceModule],
  controllers: [DirectSiteController],
  providers: [DirectSiteAuthGuard, DirectSiteClientService, DirectSiteService, DirectSiteBusyInterceptor],
})
export class DirectSiteModule {}
