/**
 * Enterprise §13.2 / §13.3 — pure workforce availability hooks (no payroll compliance claims).
 */

export type DateRange = { from: string; to: string }; // ISO dates YYYY-MM-DD inclusive

export type LeaveSpan = { staffId: string; from: string; to: string; status: "APPROVED" | "PENDING" | "REJECTED" };

/** ISO calendar day for an instant in an IANA zone (caller supplies zone-aware day string). */
export function isOnApprovedLeave(day: string, staffId: string, leaves: readonly LeaveSpan[]): boolean {
  return leaves.some(
    (l) => l.staffId === staffId && l.status === "APPROVED" && day >= l.from && day <= l.to,
  );
}

export function approvedLeaveDays(staffId: string, leaves: readonly LeaveSpan[]): string[] {
  const days = new Set<string>();
  for (const l of leaves) {
    if (l.staffId !== staffId || l.status !== "APPROVED") continue;
    let d = l.from;
    while (d <= l.to) {
      days.add(d);
      d = nextIsoDay(d);
    }
  }
  return [...days].sort();
}

function nextIsoDay(iso: string): string {
  const t = Date.parse(`${iso}T12:00:00Z`) + 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

export type CredentialSnapshot = { staffId: string; expiresOn: string | null; status: "VERIFIED" | "EXPIRED" | "UNVERIFIED" };

/** Assignment eligibility: expired licence blocks dispatch (warn-only expiry notices stay in LicenceExpiryService). */
export function licenseBlocksAssignment(day: string, cred: CredentialSnapshot): boolean {
  if (cred.status === "EXPIRED") return true;
  if (cred.expiresOn && day > cred.expiresOn) return true;
  return false;
}