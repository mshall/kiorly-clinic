/**
 * W239: pure completeness check for scribe audio. A draft must never be produced from
 * partial audio without an explicit acknowledgement, so the stop step compares the chunk
 * sequence numbers it holds with what the client says it recorded.
 */
export type ScribeAudioAssessment = {
  complete: boolean;
  received: number;
  expected: number | null;
  /** Sequence numbers that were recorded (or implied by gaps) but never arrived. */
  missing: number[];
  reason: "OK" | "NO_AUDIO" | "GAPS" | "TAIL_MISSING";
};

export function assessScribeAudio(seqs: readonly number[], expectedChunks?: number | null): ScribeAudioAssessment {
  const have = new Set(seqs);
  const expected =
    typeof expectedChunks === "number" && Number.isInteger(expectedChunks) && expectedChunks >= 0 ? expectedChunks : null;
  if (have.size === 0) {
    return { complete: false, received: 0, expected, missing: [], reason: "NO_AUDIO" };
  }
  const highest = Math.max(...have);
  const universe = Math.max(expected ?? 0, highest + 1);
  const missing: number[] = [];
  for (let i = 0; i < universe; i += 1) if (!have.has(i)) missing.push(i);
  if (missing.length === 0) return { complete: true, received: have.size, expected, missing, reason: "OK" };
  const tailOnly = missing.every((m) => m > highest);
  return { complete: false, received: have.size, expected, missing, reason: tailOnly ? "TAIL_MISSING" : "GAPS" };
}
