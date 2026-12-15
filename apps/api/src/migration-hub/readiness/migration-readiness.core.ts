/** TEMPORARY_FACADE (ADR-211): duplicate pure core retained for Nest until Hub package consume. Do not expand — land new logic in mshall/kiorly-migration-hub. */
/**
 * Migration readiness score (0–100). Pure; never invents connector maturity or auth.
 */

export type ConnectorMaturity = "UNTESTED" | "DRAFT" | "TESTING" | "CERTIFIED" | "PILOT" | "PRODUCTION" | "DEPRECATED" | "DISABLED";

export type MigrationReadinessInput = {
  /** 0–100 from compatibility assessment; missing → 0. */
  compatibilityScore?: number | null;
  /** Estimated source record volume. */
  estimatedRecordCount?: number | null;
  connectorMaturity?: ConnectorMaturity | null;
  authorizedAccessConfirmed: boolean;
  hasLawfulExportPath: boolean;
};

export type MigrationReadinessResult = {
  score: number;
  components: {
    compatibility: number;
    volume: number;
    connector: number;
    authorization: number;
  };
  blockers: string[];
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function volumeScore(count: number | null | undefined): number {
  if (count == null || !Number.isFinite(count) || count < 0) return 0;
  if (count <= 5_000) return 25;
  if (count <= 50_000) return 20;
  if (count <= 250_000) return 12;
  return 5;
}

function connectorScore(m: ConnectorMaturity | null | undefined): number {
  switch (m) {
    case "PRODUCTION":
      return 25;
    case "CERTIFIED":
    case "PILOT":
      return 20;
    case "TESTING":
      return 10;
    case "DRAFT":
      return 5;
    case "DEPRECATED":
    case "DISABLED":
    case "UNTESTED":
    case null:
    case undefined:
      return 0;
    default:
      return 0;
  }
}

export function computeMigrationReadiness(input: MigrationReadinessInput): MigrationReadinessResult {
  const blockers: string[] = [];
  const compatibility = clamp(Number(input.compatibilityScore ?? 0), 0, 25);
  const volume = volumeScore(input.estimatedRecordCount);
  const connector = connectorScore(input.connectorMaturity);
  let authorization = 0;
  if (!input.authorizedAccessConfirmed) blockers.push("authorization_required");
  else authorization += 15;
  if (!input.hasLawfulExportPath) blockers.push("lawful_export_path_required");
  else authorization += 10;
  if (input.connectorMaturity === "UNTESTED" || input.connectorMaturity == null) {
    blockers.push("connector_untested");
  }
  if (input.connectorMaturity === "DISABLED" || input.connectorMaturity === "DEPRECATED") {
    blockers.push("connector_not_usable");
  }

  const score = clamp(compatibility + volume + connector + authorization, 0, 100);
  return {
    score: blockers.includes("authorization_required") || blockers.includes("lawful_export_path_required")
      ? Math.min(score, 40)
      : score,
    components: { compatibility, volume, connector, authorization },
    blockers,
  };
}
