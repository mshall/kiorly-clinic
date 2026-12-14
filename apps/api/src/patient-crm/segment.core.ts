import type { PatientAcquisitionChannel } from "@prisma/client";
import { classifyLifecycle, type LifecycleInput, type PatientLifecycleStage } from "./lifecycle.core";

export type MarketingSegmentKey = `${PatientLifecycleStage}:${PatientAcquisitionChannel | "UNKNOWN"}`;

export type SegmentPatientFacts = LifecycleInput & {
  patientId: string;
  acquisitionChannel: PatientAcquisitionChannel | null;
};

export function segmentKey(lifecycle: PatientLifecycleStage, channel: PatientAcquisitionChannel | null | undefined): MarketingSegmentKey {
  return `${lifecycle}:${channel ?? "UNKNOWN"}`;
}

/** Pure aggregation: counts per lifecycle × acquisition channel. No PHI in the output keys beyond channel enum. */
export function aggregateSegments(patients: readonly SegmentPatientFacts[], now: Date): { segments: { key: MarketingSegmentKey; lifecycle: PatientLifecycleStage; acquisitionChannel: PatientAcquisitionChannel | null; count: number }[]; total: number } {
  const counts = new Map<MarketingSegmentKey, { lifecycle: PatientLifecycleStage; acquisitionChannel: PatientAcquisitionChannel | null; count: number }>();
  for (const p of patients) {
    const lifecycle = classifyLifecycle({ ...p, now });
    const key = segmentKey(lifecycle, p.acquisitionChannel);
    const cur = counts.get(key);
    if (cur) cur.count += 1;
    else counts.set(key, { lifecycle, acquisitionChannel: p.acquisitionChannel, count: 1 });
  }
  const segments = [...counts.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  return { segments, total: patients.length };
}