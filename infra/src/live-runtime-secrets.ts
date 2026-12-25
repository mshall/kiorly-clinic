/**
 * W541: secrets the LIVE (non-demo) CDK stack generates for itself (Secrets Manager `generateSecretString`, never printed, never in git) and
 * injects into App Runner by reference. The API runs with NODE_ENV=production and refuses clinician national id storage without the key
 * (it answers 503 CLINICIAN_PII_KEY_NOT_CONFIGURED), see apps/api/src/clinician-verification/field-crypto.ts.
 *
 *  - CLINICIAN_PII_ENCRYPTION_KEY: AES-256-GCM key for the clinician national id (and the Kiorly Connect intake key envelope).
 *
 * The secret is created on the first governed LIVE deploy after this change and is RETAINED when the stack is deleted or the resource is
 * replaced: once a national id is stored under the key, losing it makes that data unreadable. Never rotate by replacing the secret.
 * A key exists only here: production without it throws on both seal and open, so no ciphertext can exist under any other key source.
 * The synthetic Demo stack has its own list in demo-runtime-secrets.ts.
 */
export interface LiveRuntimeSecret {
  /** Logical id of the construct (stable: renaming it replaces the secret). */
  id: string;
  /** JSON key that holds the value; App Runner injects `<arn>:<key>::`. */
  jsonKey: string;
  envName: string;
  length: number;
  excludePunctuation: true;
}

export function liveRuntimeSecrets(): LiveRuntimeSecret[] {
  return [{ id: "ClinicianPiiKey", jsonKey: "key", envName: "CLINICIAN_PII_ENCRYPTION_KEY", length: 64, excludePunctuation: true }];
}
