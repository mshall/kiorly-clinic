/**
 * KX-21 §01 secrets adapter: `getSecret(ref)`. The only place that may import the Secrets Manager SDK.
 * Swap the implementation (Azure Key Vault, GCP Secret Manager) without touching callers.
 */
export interface SecretsAdapter {
  /** Returns the raw secret string, or null when missing / unreadable (never throws). */
  getSecret(ref: string): Promise<string | null>;
}

export class AwsSecretsManagerAdapter implements SecretsAdapter {
  async getSecret(ref: string): Promise<string | null> {
    try {
      const sm = await import("@aws-sdk/client-secrets-manager");
      const client = new sm.SecretsManagerClient({});
      const out = await client.send(new sm.GetSecretValueCommand({ SecretId: ref }));
      return out.SecretString?.trim() || null;
    } catch {
      return null;
    }
  }
}

let current: SecretsAdapter | undefined;

export function getSecretsAdapter(): SecretsAdapter {
  return (current ??= secretsAdapterFromEnv());
}

/** Test seam. */
export function setSecretsAdapter(adapter: SecretsAdapter): void {
  current = adapter;
}

/**
 * W66: portable secrets source for runtimes that inject secrets as environment variables (Huawei CCE/ECS secret injection, Kubernetes, self-hosted).
 * `getSecret("a/b-c")` reads env `a_b_c` upper-cased (non-alphanumerics become `_`). Select with `SECRETS_PROVIDER=env`; default stays AWS Secrets Manager.
 */
export class EnvSecretsAdapter implements SecretsAdapter {
  constructor(private readonly env: Record<string, string | undefined> = process.env) {}
  async getSecret(ref: string): Promise<string | null> {
    const v = this.env[ref.toUpperCase().replace(/[^A-Z0-9]+/g, "_")];
    return v?.trim() || null;
  }
}

export function secretsAdapterFromEnv(env: Record<string, string | undefined> = process.env): SecretsAdapter {
  const kind = (env.SECRETS_PROVIDER ?? "aws-sm").trim().toLowerCase();
  if (kind === "env") return new EnvSecretsAdapter(env);
  if (kind === "aws-sm") return new AwsSecretsManagerAdapter();
  throw new Error(`SECRETS_PROVIDER=${kind} has no adapter yet (supported: aws-sm, env); add an adapter here, callers do not change`);
}
