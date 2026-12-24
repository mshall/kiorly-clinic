import { createHash } from "node:crypto";

/** Stable JSON: object keys sorted recursively so the same payload always hashes the same (ADR-212). */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function policyRequestHash(payload: { kind: string; scopeNodeId: string | null; rules: unknown; effectiveFrom: string }): string {
  return createHash("sha256").update(canonicalJson(payload)).digest("hex");
}

/** undefined/blank => no key; "invalid" when outside 8..200 visible ASCII characters. */
export function validateIdempotencyKey(raw: string | undefined): string | null | "invalid" {
  const v = raw?.trim();
  if (!v) return null;
  return /^[\x21-\x7e]{8,200}$/.test(v) ? v : "invalid";
}
