/**
 * P2.40 — deterministic waiting estimates; omit when sample insufficient.
 */

export type WaitSample = { bookedAtMs: number; admittedAtMs: number };

export type WaitEstimate =
  | { ok: true; estimatedAdmissionMs: number; sampleSize: number; freshnessMs: number; uncertaintyMs: number }
  | { ok: false; code: "INSUFFICIENT_SAMPLE"; sampleSize: number; minimum: number };

export function estimateAdmission(input: {
  bookedTimeMs: number;
  samples: readonly WaitSample[];
  nowMs: number;
  minimumSamples?: number;
}): WaitEstimate {
  const min = input.minimumSamples ?? 5;
  const recent = input.samples.filter((s) => input.nowMs - s.admittedAtMs < 4 * 3600_000);
  if (recent.length < min) {
    return { ok: false, code: "INSUFFICIENT_SAMPLE", sampleSize: recent.length, minimum: min };
  }
  const waits = recent.map((s) => s.admittedAtMs - s.bookedAtMs).filter((w) => w >= 0);
  waits.sort((a, b) => a - b);
  const mid = waits[Math.floor(waits.length / 2)]!;
  const p90 = waits[Math.min(waits.length - 1, Math.floor(waits.length * 0.9))]!;
  return {
    ok: true,
    estimatedAdmissionMs: input.bookedTimeMs + mid,
    sampleSize: waits.length,
    freshnessMs: input.nowMs - Math.max(...recent.map((s) => s.admittedAtMs)),
    uncertaintyMs: Math.max(0, p90 - mid),
  };
}
