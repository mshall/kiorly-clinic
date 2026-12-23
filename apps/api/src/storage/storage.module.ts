import { Global, Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import * as path from "node:path";
import { LocalUploadBlobStorage } from "./local-upload-blob.storage";
import { S3UploadBlobStorage } from "../platform/adapters";
import { s3CompatOptionsFromEnv } from "../platform/adapters/s3-compat.config";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "./upload-blob.storage";
import { DocumentProcessingService } from "./processing/document-processing.service";
import { StorageProcessingWorker } from "./processing/processing.worker";
import { ClinicProviderHost } from "../provider-host/provider-host.service";
import { ScanningUploadBlobStorage } from "./scanning-upload-blob.storage";
import { PrismaModule } from "../prisma/prisma.module";

@Global()
@Module({
  imports: [ConfigModule, PrismaModule],
  providers: [
    {
      provide: UPLOAD_BLOB_STORAGE,
      useFactory: (config: ConfigService, providerHost: ClinicProviderHost) => {
        const base = ((): UploadBlobStorage => {
        const driver = (config.get<string>("UPLOAD_STORAGE") ?? "local").toLowerCase();
        if (driver === "s3") {
          const bucket = config.get<string>("S3_UPLOAD_BUCKET");
          if (!bucket?.trim()) {
            throw new Error("S3_UPLOAD_BUCKET is required when UPLOAD_STORAGE=s3");
          }
          const region = config.get<string>("AWS_REGION") ?? config.get<string>("AWS_DEFAULT_REGION") ?? "eu-central-1";
          return new S3UploadBlobStorage(bucket.trim(), region, s3CompatOptionsFromEnv(process.env));
        }
        const root = config.get<string>("UPLOAD_LOCAL_ROOT") ?? path.join(process.cwd(), "uploads");
        return new LocalUploadBlobStorage(root);
        })();
        return new ScanningUploadBlobStorage(base, providerHost); // E47: pass-through unless PROVIDER_MALWARE_ENABLED=true
      },
      inject: [ConfigService, ClinicProviderHost],
    },
    DocumentProcessingService,
    StorageProcessingWorker,
  ],
  exports: [UPLOAD_BLOB_STORAGE, DocumentProcessingService],
})
export class StorageModule {}
