/**
 * §04 Laboratory — administrative report versioning (no clinical interpretation).
 * Prove v1 → corrected v2 preserves original; authorised view tracks current.
 */

export type LabReportVersion = {
  version: number;
  status: "RELEASED" | "SUPERSEDED" | "WITHDRAWN";
  releasedAt: string;
  correctionReason?: string;
};

export type LabReportLineage = {
  orderId: string;
  versions: LabReportVersion[];
  currentVersion: number;
};

export function releaseInitial(orderId: string, at: string): LabReportLineage {
  return {
    orderId,
    versions: [{ version: 1, status: "RELEASED", releasedAt: at }],
    currentVersion: 1,
  };
}

export function releaseCorrection(lineage: LabReportLineage, at: string, reason: string): LabReportLineage {
  const prev = lineage.versions.map((v) =>
    v.version === lineage.currentVersion && v.status === "RELEASED"
      ? { ...v, status: "SUPERSEDED" as const }
      : v,
  );
  const nextVersion = lineage.currentVersion + 1;
  return {
    orderId: lineage.orderId,
    versions: [...prev, { version: nextVersion, status: "RELEASED", releasedAt: at, correctionReason: reason }],
    currentVersion: nextVersion,
  };
}

export function authorisedView(lineage: LabReportLineage): LabReportVersion {
  const cur = lineage.versions.find((v) => v.version === lineage.currentVersion);
  if (!cur || cur.status !== "RELEASED") {
    throw Object.assign(new Error("NO_AUTHORISED_RELEASE"), { code: "NO_AUTHORISED_RELEASE" });
  }
  return cur;
}

export function preservedOriginal(lineage: LabReportLineage): LabReportVersion | undefined {
  return lineage.versions.find((v) => v.version === 1);
}
