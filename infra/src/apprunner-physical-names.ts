/**
 * App Runner connector / autoscale / observability names are unique per AWS account+region.
 * Frankfurt keeps stable legacy names that match the live stack — avoid renaming (replacement churn).
 */
export function appRunnerPhysicalNames(hostCell: string, envSlug?: string): {
  vpcConnectorName: string;
  autoScalingName: string;
  observabilityName: string;
} {
  if (envSlug) {
    // Separate named stack (e.g. the synthetic Demo test environment): never reuse the live names.
    const e = envSlug.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
    const c = hostCell.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
    return {
      vpcConnectorName: `kiorly-conn-${c}-${e}`,
      // App Runner limits AutoScalingConfigurationName to 32 chars: keep the demo name short.
      autoScalingName: `kiorly-api-as-${c}-${e}`,
      observabilityName: `kiorly-api-obs-${c}-${e}`,
    };
  }
  if (hostCell === "frankfurt") {
    return {
      vpcConnectorName: "kiorly-clinic-connector",
      autoScalingName: "kiorly-api-autoscale",
      observabilityName: "kiorly-api-observability",
    };
  }
  const slug = hostCell.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  return {
    vpcConnectorName: `kiorly-conn-${slug}`,
    autoScalingName: `kiorly-api-autoscale-${slug}`,
    observabilityName: `kiorly-api-obs-${slug}`,
  };
}