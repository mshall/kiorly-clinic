import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { type AuditDigestStore, DIGEST_PREFIX, type DigestRecord, DigestStoreUnauthorized, digestKey, parseDigestRecord, type PutResult, safeDigestId } from "../../audit/audit-digest-store";
import type { Baseline } from "../../audit/audit-integrity";
import { s3ClientConfig, type S3CompatOptions } from "./s3-compat.config";

const isDenied = (e: unknown) => {
  const x = e as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return x?.$metadata?.httpStatusCode === 403 || ["AccessDenied", "AccessDeniedException", "Forbidden", "InvalidAccessKeyId", "SignatureDoesNotMatch", "ExpiredToken"].includes(String(x?.name ?? x?.Code));
};

/** S3 adapter: the EXISTING private bucket, key prefix `audit-digests/`. Needs s3:PutObject, s3:GetObject on `<bucket>/audit-digests/*` and s3:ListBucket on the bucket (prefix `audit-digests/`). */
export class S3AuditDigestStore implements AuditDigestStore {
  readonly kind = "s3" as const;
  private readonly client: S3Client;
  constructor(private readonly bucket: string, region: string, client?: S3Client, private readonly opts: S3CompatOptions = {}) { this.client = client ?? new S3Client(s3ClientConfig(region, opts)); }
  async put(rec: DigestRecord): Promise<PutResult> {
    try {
      await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: digestKey(rec.tenantId, rec.day), Body: JSON.stringify(rec), ContentType: "application/json", ...(this.opts.sse === "none" ? {} : { ServerSideEncryption: "AES256" as const }), IfNoneMatch: "*" }));
      return "WRITTEN";
    } catch (e) {
      const x = e as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (x?.$metadata?.httpStatusCode === 412 || x?.name === "PreconditionFailed") return "EXISTS";
      if (isDenied(e)) throw new DigestStoreUnauthorized("s3:PutObject", e);
      throw e;
    }
  }
  async list(tenantId: string): Promise<Baseline> {
    if (!safeDigestId(tenantId)) throw new Error("invalid tenant");
    const out: Baseline = [];
    try {
      let token: string | undefined;
      do {
        const page = await this.client.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: `${DIGEST_PREFIX}${tenantId}/`, ContinuationToken: token }));
        for (const o of page.Contents ?? []) {
          if (!o.Key?.endsWith(".json")) continue;
          const got = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: o.Key }));
          const r = parseDigestRecord((await got.Body?.transformToString()) ?? "");
          if (r) out.push({ day: r.day, digest: r.digest });
        }
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
    } catch (e) {
      if (isDenied(e)) throw new DigestStoreUnauthorized("s3:ListBucket / s3:GetObject", e);
      throw e;
    }
    return out.sort((a, b) => a.day.localeCompare(b.day));
  }
}

