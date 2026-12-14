/**
 * Portfolio scoping for commercial leads (pure).
 * Non-platform sales reps see/mutate only assigned portfolio.
 */

export type LeadAccessSubject = {
  userId: string;
  salesRepId: string | null;
  isPlatformSuperAdmin: boolean;
};

export type LeadAccessRecord = {
  id: string;
  ownerUserId: string | null;
  ownerSalesRepId: string | null;
};

export type LeadAccessResult = { ok: true } | { ok: false; reason: "NOT_IN_PORTFOLIO" };

export function assertLeadAccess(subject: LeadAccessSubject, lead: LeadAccessRecord): LeadAccessResult {
  if (subject.isPlatformSuperAdmin) return { ok: true };
  if (lead.ownerUserId && lead.ownerUserId === subject.userId) return { ok: true };
  if (subject.salesRepId && lead.ownerSalesRepId && lead.ownerSalesRepId === subject.salesRepId) return { ok: true };
  return { ok: false, reason: "NOT_IN_PORTFOLIO" };
}

/** Default list filter: portfolio only unless platform admin explicitly requests all. */
export function leadListScope(subject: LeadAccessSubject, opts?: { allPortfolios?: boolean }): {
  ownerUserId?: string;
  ownerSalesRepId?: string;
  unrestricted: boolean;
} {
  if (subject.isPlatformSuperAdmin && opts?.allPortfolios) {
    return { unrestricted: true };
  }
  return {
    unrestricted: false,
    ownerUserId: subject.userId,
    ownerSalesRepId: subject.salesRepId ?? undefined,
  };
}
