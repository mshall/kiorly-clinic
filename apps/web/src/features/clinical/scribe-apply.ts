/**
 * W239: applying a scribe draft to the chart must never overwrite what the clinician already wrote.
 */
export const SOAP_KEYS = ["subjective", "objective", "assessment", "plan"] as const;
export type SoapKey = (typeof SOAP_KEYS)[number];
export type SoapText = Partial<Record<SoapKey, string>>;

export type ApplyPlan = {
  /** Text to put in each selected field (existing text is always kept). */
  merged: SoapText;
  /** Selected fields where the clinician already wrote different text; appending needs confirmation. */
  conflicts: SoapKey[];
};

function norm(s: string | undefined): string {
  return (s ?? "").trim();
}

export function planScribeApply(current: SoapText, draft: SoapText, selected: readonly SoapKey[]): ApplyPlan {
  const merged: SoapText = {};
  const conflicts: SoapKey[] = [];
  for (const k of selected) {
    const incoming = norm(draft[k]);
    if (!incoming) continue;
    const existing = norm(current[k]);
    if (!existing) {
      merged[k] = incoming;
    } else if (existing.includes(incoming)) {
      merged[k] = current[k] ?? existing;
    } else {
      merged[k] = `${current[k]!.replace(/\s+$/, "")}\n\n${incoming}`;
      conflicts.push(k);
    }
  }
  return { merged, conflicts };
}
