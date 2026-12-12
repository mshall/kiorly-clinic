import { createHash, randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { BadRequestException, ForbiddenException, PayloadTooLargeException } from "@nestjs/common";
import { objectStore } from "@kiorly/engines";
import type { UploadBlobStorage } from "../storage/upload-blob.storage.contract";

const { DEFAULT_POLICY, keyBelongsTo, objectKey, sniffType } = objectStore;
type FileCategory = objectStore.FileCategory;

/**
 * Shared clinical media for the Nurse and Physio rows (S26 adoption: N02 wound photos, N10 doctor-order photos, T03 exercise images and videos).
 * One rule set from @kiorly/engines object-store: type sniffed from the bytes (never the client's header or file name), category size and type policy,
 * SHA-256 recorded, key = organisation / category / year / month / random id (no patient name, number or file name). Bytes go to the Clinic's upload storage
 * (local in dev, private S3 in production) through the malware-scanning wrapper (E47), never into the database.
 */
export type StoredMedia = { key: string; contentType: string; sizeBytes: number; sha256: string };

/** Upload caps for the multipart routes (the engines policy allows more; the Clinic API keeps requests small). */
export const MEDIA_ROUTE_LIMIT: Record<"CLINICAL_PHOTO" | "CLINICAL_VIDEO" | "DOCUMENT", number> = { CLINICAL_PHOTO: 10 * 1024 * 1024, CLINICAL_VIDEO: 60 * 1024 * 1024, DOCUMENT: 10 * 1024 * 1024 };

export async function storeClinicalMedia(storage: UploadBlobStorage, tenantId: string, category: "CLINICAL_PHOTO" | "CLINICAL_VIDEO" | "DOCUMENT", file: { buffer?: Buffer; size?: number } | undefined): Promise<StoredMedia> {
  if (!file?.buffer?.length) throw new BadRequestException("A file is required");
  const bytes = file.buffer;
  if (bytes.length > Math.min(MEDIA_ROUTE_LIMIT[category], DEFAULT_POLICY[category as FileCategory].maxBytes)) throw new PayloadTooLargeException(`The file is larger than ${Math.round(MEDIA_ROUTE_LIMIT[category] / 1024 / 1024)} MB`);
  const type = sniffType(bytes);
  if (!type || !DEFAULT_POLICY[category as FileCategory].types.includes(type)) throw new BadRequestException({ code: "UNSUPPORTED_FILE_TYPE", message: `Allowed: ${DEFAULT_POLICY[category as FileCategory].types.join(", ")}` });
  const key = objectKey(tenantId, category as FileCategory, new Date().toISOString(), randomUUID().replace(/-/g, ""));
  await storage.put("clinical-media", key, bytes, type); // E47 scanning wrapper refuses infected files when scanning is on
  return { key, contentType: type, sizeBytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}

/** Stream a stored file for its own organisation only. */
export async function readClinicalMedia(storage: UploadBlobStorage, tenantId: string, key: string): Promise<Readable> {
  if (!keyBelongsTo(key, tenantId)) throw new ForbiddenException("Not this organisation's file");
  return storage.getReadStream("clinical-media", key);
}
