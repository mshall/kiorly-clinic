/**
 * S02: checksum-aware storage deduplication core (pure; no upload-path integration here).
 *
 * Authorized scope: the caller passes only documents of the same tenant/scope (e.g. the rows
 * already filtered by tenantId in the service). This core never mixes tenants and performs no
 * database access — it only compares the candidate against the existing documents it is given.
 *
 * A document is a duplicate only when its SHA-256 content hash is non-blank AND equal to an
 * existing document's non-blank hash, AND its size in bytes is exactly equal. A null, empty or
 * whitespace-only hash never matches. Hash comparison is trimmed and case-insensitive (hex
 * digests are case-insensitive representations of the same checksum); the returned duplicate id
 * is the first matching existing document in iteration order.
 *
 * A duplicate is not charged again: dedupeDecision returns chargeBytes=false for DUPLICATE and
 * chargeBytes=true for NEW.
 */

import { createHash } from "node:crypto";

export type DedupeCandidate = {
  sha256: string;
  sizeBytes: number;
};

export type ExistingDocument = {
  id: string;
  sha256: string | null;
  sizeBytes: number;
};

export type DedupeDecision = {
  kind: "DUPLICATE" | "NEW";
  duplicateOf: string | null;
  /** True only when a new document's bytes should be added to the tenant's storage gauge. */
  chargeBytes: boolean;
};

/** Canonical sha256 hex digest (lowercase, 64 chars) of a UTF-8 string or raw bytes. */
export function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function normalizeHash(sha256: string | null | undefined): string | null {
  if (typeof sha256 !== "string") return null;
  const normalized = sha256.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

/**
 * Returns the id of the existing document that matches the candidate on both SHA-256 and exact
 * size in bytes, or null when no existing document matches. Null/blank hashes never match.
 */
export function findDuplicateDocument(
  candidate: DedupeCandidate,
  existing: readonly ExistingDocument[],
): string | null {
  const candidateHash = normalizeHash(candidate.sha256);
  if (candidateHash === null) return null;

  for (const document of existing) {
    const existingHash = normalizeHash(document.sha256);
    if (existingHash === null) continue;
    if (existingHash !== candidateHash) continue;
    if (document.sizeBytes !== candidate.sizeBytes) continue;
    return document.id;
  }
  return null;
}

/**
 * Decides whether the candidate is a duplicate (not charged again) or new (charged). Any
 * duplicate match returns DUPLICATE with duplicateOf set to the matching document id.
 */
export function dedupeDecision(
  candidate: DedupeCandidate,
  existing: readonly ExistingDocument[],
): DedupeDecision {
  const duplicateOf = findDuplicateDocument(candidate, existing);
  if (duplicateOf !== null) {
    return { kind: "DUPLICATE", duplicateOf, chargeBytes: false };
  }
  return { kind: "NEW", duplicateOf: null, chargeBytes: true };
}
