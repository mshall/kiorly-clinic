import { S3AuditDigestStore } from "../platform/adapters/audit-digest.s3.adapter";
import { s3CompatOptionsFromEnv } from "../platform/adapters/s3-compat.config";
import { type AuditDigestStore, FileAuditDigestStore } from "./audit-digest-store";

/** `AUDIT_DIGEST_DIR` (local files) wins; else `S3_UPLOAD_BUCKET` (+ `AWS_REGION`); else null and the job logs that no store is configured. */
export function createAuditDigestStore(env: NodeJS.ProcessEnv = process.env): AuditDigestStore | null {
  const dir = env.AUDIT_DIGEST_DIR?.trim();
  if (dir) return new FileAuditDigestStore(dir);
  const bucket = env.S3_UPLOAD_BUCKET?.trim();
  if (bucket) return new S3AuditDigestStore(bucket, env.AWS_REGION?.trim() || "eu-central-1", undefined, s3CompatOptionsFromEnv(env));
  return null;
}
