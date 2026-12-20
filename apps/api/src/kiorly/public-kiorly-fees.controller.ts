import { Controller, Get, Header, NotFoundException, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { MarketplaceCommissionService } from "./kiorly-commission.service";

@ApiTags("public")
@Controller("public/kiorly-fees")
export class PublicKiorlyFeesController {
  constructor(private readonly kiorly: MarketplaceCommissionService) {}

  @Get()
  @Header("Cache-Control", "public, max-age=300, stale-while-revalidate=600")
  @ApiOperation({ summary: "Public Kiorly marketplace fee card per market (no auth)" })
  @ApiOkResponse()
  async list(@Query("market") market?: string) {
    try {
      return await this.kiorly.listPublic(market?.trim() || "EG");
    } catch (e) {
      if (e instanceof NotFoundException) throw e;
      throw e;
    }
  }
}