import { createHash } from "node:crypto";
import type { Readable } from "node:stream";
import { HttpException, HttpStatus, Logger } from "@nestjs/common";
import { providers } from "@kiorly/engines";
import type { ClinicProviderHost } from "../provider-host/provider-host.service";
import { providerFamilyEnabled } from "../provider-host/provider-host.service";
import type { UploadBlobStorage } from "./upload-blob.storage";
import type { UploadKind } from "./upload-kind";

/**
 * E47 Document and Media: malware scan in front of every upload. Decorates the real storage; `put` is the one choke point all uploads pass.
 *  - OFF (default; PROVIDER_MALWARE_ENABLED unset): a pure pass-through, no provider code runs, nothing is written anywhere else.
 *  - ON: the bytes go through the shared malware port (fixture in simulated mode, a scanner Kiorly runs when an organisation configures one). FAIL CLOSED:
 *    only CLEAN is stored; INFECTED, UNKNOWN, ERROR and any provider failure are refused with 422 UPLOAD_QUARANTINED and nothing is written to storage.
 * Reads, existence checks and deletes are never scanned. The organisation id is the first segment of the storage key (`<tenantId>/...`).
 */
const log = new Logger("UploadScan");
const MAX = providers.malware.MAX_SCAN_BYTES;

export class ScanningUploadBlobStorage implements UploadBlobStorage {
  constructor(private readonly inner: UploadBlobStorage, private readonly host: ClinicProviderHost, private readonly enabled: () => boolean = () => providerFamilyEnabled("malware")) {}

  async put(kind: UploadKind, relativeKey: string, body: Buffer, contentType: string): Promise<void> {
    if (!this.enabled()) return this.inner.put(kind, relativeKey, body, contentType);
    const orgId = relativeKey.split("/")[0] || "unknown";
    const sha256 = createHash("sha256").update(body).digest("hex");
    let safe = false;
    try {
      const r = await this.host.host.call(providers.malware.malwareFamily, { orgId }, "scan", (p) => p.scan({ filename: relativeKey.split("/").pop() ?? "upload", sizeBytes: body.length, sha256, bytes: body.length <= MAX ? body : undefined }), { readOnly: true });
      safe = providers.malware.isSafeToStore(r.value);
      if (!safe) log.warn(`upload quarantined (${r.value.verdict}) org=${orgId} sha256=${sha256.slice(0, 12)}`);
    } catch (e) {
      log.warn(`upload scan failed closed org=${orgId}: ${(e as Error).message}`);
    }
    if (!safe) throw new HttpException({ code: "UPLOAD_QUARANTINED", message: "The file could not be verified as safe and was not stored" }, HttpStatus.UNPROCESSABLE_ENTITY);
    return this.inner.put(kind, relativeKey, body, contentType);
  }
  assertExists(kind: UploadKind, relativeKey: string): Promise<void> { return this.inner.assertExists(kind, relativeKey); }
  getReadStream(kind: UploadKind, relativeKey: string): Promise<Readable> { return this.inner.getReadStream(kind, relativeKey); }
  deleteObject(kind: UploadKind, relativeKey: string): Promise<void> { return this.inner.deleteObject(kind, relativeKey); }
}
