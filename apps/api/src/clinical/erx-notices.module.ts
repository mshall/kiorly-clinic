import { Module } from "@nestjs/common";
import { ErxNoticesController, MarketplaceErxEventsController } from "./erx-notices.controller";
import { ErxNoticeService } from "./erx-notices.service";
import { RxClarificationService } from "./rx-clarification.service";

@Module({ controllers: [ErxNoticesController], providers: [ErxNoticeService, RxClarificationService], exports: [ErxNoticeService, RxClarificationService] })
export class ErxNoticesModule {}
