/**
 * W535: secrets the separate synthetic Demo TEST stack generates for itself (Secrets Manager `generateSecretString`, never printed, never in git)
 * and injects into App Runner by reference. The API runs with NODE_ENV=production and refuses to use these features without them:
 *  - HEALTH_DETAIL_TOKEN: unlocks `/health/ready` and `/health/providers` detail for an `X-Health-Token` caller (KX-PT-L2), so the Business journey can prove
 *    provider modes (S15/S17) from outside. Its Secrets Manager name is deterministic so a read-only scoped TEST role can be limited to exactly this secret.
 *  - CLINICIAN_PII_ENCRYPTION_KEY: provider verification with a national id (was an unhandled 500 on this stack).
 *  - HOME_VISIT_ADDRESS_ENCRYPTION_KEY: same class (home addresses at rest).
 * Demo only: the live and pilot stacks never use this list.
 */
export interface DemoRuntimeSecret {
  /** Logical id of the construct. */
  id: string;
  /** Secrets Manager name; undefined = generated name. */
  secretName?: string;
  /** JSON key that holds the value; App Runner injects `<arn>:<key>::`. */
  jsonKey: string;
  envName: string;
  length: number;
  excludePunctuation: true;
}

export function demoRuntimeSecrets(stackId: string): DemoRuntimeSecret[] {
  return [
    { id: "HealthDetailToken", secretName: `${stackId}/health-detail-token`, jsonKey: "token", envName: "HEALTH_DETAIL_TOKEN", length: 64, excludePunctuation: true },
    { id: "ClinicianPiiKey", jsonKey: "key", envName: "CLINICIAN_PII_ENCRYPTION_KEY", length: 64, excludePunctuation: true },
    { id: "HomeVisitAddressKey", jsonKey: "key", envName: "HOME_VISIT_ADDRESS_ENCRYPTION_KEY", length: 64, excludePunctuation: true },
  ];
}
