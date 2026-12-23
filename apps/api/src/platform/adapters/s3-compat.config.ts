/**
 * W66 (23 Dec 2026, cloud-agnostic): optional S3-compatible endpoint settings, read from env, so the same S3 adapters can talk to
 * Huawei OBS, MinIO, Ceph or another S3-compatible store without code changes. Defaults are unchanged (AWS S3, SSE AES256).
 *   S3_ENDPOINT            full https URL of the S3-compatible endpoint (unset = AWS S3 for AWS_REGION)
 *   S3_FORCE_PATH_STYLE    "true" for path-style addressing (MinIO, many self-hosted stores)
 *   S3_SSE                 "AES256" (default) | "none" (the store applies encryption itself, e.g. bucket-level KMS)
 * Whether a given store honours every S3 header (SSE, If-None-Match) is verified per provider; see READINESS_LEVELS.md.
 */
export type S3CompatOptions = { endpoint?: string; forcePathStyle?: boolean; sse?: "AES256" | "none" };

export function s3CompatOptionsFromEnv(env: Record<string, string | undefined> = process.env): S3CompatOptions {
  const endpoint = env.S3_ENDPOINT?.trim();
  if (endpoint && !/^https?:\/\//i.test(endpoint)) throw new Error("S3_ENDPOINT must be an http(s) URL");
  const sseRaw = (env.S3_SSE ?? "AES256").trim().toLowerCase();
  if (sseRaw !== "aes256" && sseRaw !== "none") throw new Error("S3_SSE must be AES256 or none");
  return {
    ...(endpoint ? { endpoint } : {}),
    ...(env.S3_FORCE_PATH_STYLE?.trim().toLowerCase() === "true" ? { forcePathStyle: true } : {}),
    sse: sseRaw === "none" ? "none" : "AES256",
  };
}

/** Constructor config for `new S3Client(...)`. */
export function s3ClientConfig(region: string, o: S3CompatOptions = {}): {
  region: string;
  endpoint?: string;
  forcePathStyle?: boolean;
  requestChecksumCalculation?: "WHEN_REQUIRED";
  responseChecksumValidation?: "WHEN_REQUIRED";
} {
  return {
    region,
    ...(o.endpoint
      ? {
          endpoint: o.endpoint,
          // Recent SDK versions add CRC32 checksum headers / aws-chunked bodies by default, which non-AWS stores often reject; only when required.
          requestChecksumCalculation: "WHEN_REQUIRED" as const,
          responseChecksumValidation: "WHEN_REQUIRED" as const,
        }
      : {}),
    ...(o.forcePathStyle ? { forcePathStyle: true } : {}),
  };
}
