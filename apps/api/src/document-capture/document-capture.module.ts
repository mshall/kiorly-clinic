import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { CaptureSweeperWorker } from "./capture-sweeper.worker";
import { DocumentCaptureController } from "./document-capture.controller";
import { DocumentCaptureService } from "./document-capture.service";

/** DC-07 Document Capture backend upload contract. Uses the global StorageModule (UPLOAD_BLOB_STORAGE, malware-scanning wrapper); owns no storage of its own. */
@Module({
  imports: [PrismaModule],
  controllers: [DocumentCaptureController],
  providers: [DocumentCaptureService, CaptureSweeperWorker],
  exports: [DocumentCaptureService],
})
export class DocumentCaptureModule {}
