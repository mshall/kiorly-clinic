export const KX_E2E_EMAIL_DOMAIN = "kx-e2e.kiorly.test";
export const SYNTHETIC_TEST_TENANT_NAME_PREFIX = "[TEST]";
export const SYNTHETIC_OPS_DEPTH_FLAG = "clinic.ops_depth_v4";

export function isSyntheticTestTenant(tenant: { name: string }): boolean {
  const n = tenant.name.trim();
  return n.startsWith(SYNTHETIC_TEST_TENANT_NAME_PREFIX) || n.includes("(DEMO)");
}
