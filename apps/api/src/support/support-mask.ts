/**
 * PHI masking helpers for the default (non-unmasked) support chart view.
 *
 * Pure functions with no Nest/Prisma imports so they can be unit-tested without a database.
 * S22-R028: default support view must not expose identifiable patient details.
 */

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `***${digits.slice(-4)}`;
}

export function maskNationalId(id: string | null | undefined): string | null {
  if (!id) return null;
  if (id.length <= 4) return "****";
  return `${"*".repeat(Math.max(id.length - 4, 0))}${id.slice(-4)}`;
}

/**
 * Masks a person name to its first character plus `***` so the full given/family name
 * (English or Arabic) is never exposed in the default support view. Single-character
 * names are fully masked because showing the only character would reveal the name.
 */
export function maskName(name: string | null | undefined): string | null {
  if (!name) return null;
  const chars = Array.from(name.trim());
  if (chars.length === 0) return null;
  if (chars.length === 1) return "***";
  return `${chars[0]}***`;
}

/**
 * Masks a medical record number, keeping at most its last 4 characters
 * (e.g. `MRN-PA04-123456` -> `***3456`). Short MRNs are fully masked.
 */
export function maskMrn(mrn: string | null | undefined): string | null {
  if (!mrn) return null;
  const value = mrn.trim();
  if (value.length === 0) return null;
  if (value.length <= 4) return "***";
  return `***${value.slice(-4)}`;
}
