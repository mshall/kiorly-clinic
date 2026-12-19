import { RecordShareScope } from "@prisma/client";

export const RECORD_SHARE_SCOPES = [
  RecordShareScope.VISIT_SUMMARY,
  RecordShareScope.PRESCRIPTIONS,
  RecordShareScope.LAB_RESULTS,
  RecordShareScope.SHARE_WITH_OTHER_CLINICS,
  RecordShareScope.RADIOLOGY_REFERRALS,
] as const;

export type RecordShareScopeId = (typeof RECORD_SHARE_SCOPES)[number];

/**
 * D-47: what a record-share grant authorises. A scope is enforceable only when a wired Clinic -> Kiorly outbox flow sends the
 * listed record types under that exact scope and the patient holds an active grant (revoked and tenant-bound checks stay in the
 * dispatch guard). `wired: false` is default-deny (D-44): the scope cannot be granted, a stored row never counts as active and
 * the dispatch guard never sends an event that claims it.
 *
 * SHARE_WITH_OTHER_CLINICS has no wired flow, no scoped record set and no expiry/revocation grant flow, so it stays denied.
 * It remains in the enum and in RECORD_SHARE_SCOPES so an old row can still be revoked (consent withdrawal is never blocked).
 */
export const RECORD_SHARE_SCOPE_POLICY: Record<RecordShareScope, { wired: boolean; recordTypes: readonly string[] }> = {
  [RecordShareScope.VISIT_SUMMARY]: { wired: true, recordTypes: ["visit_summary"] },
  [RecordShareScope.PRESCRIPTIONS]: { wired: true, recordTypes: ["prescription"] },
  [RecordShareScope.LAB_RESULTS]: { wired: true, recordTypes: ["lab_order", "lab_result"] },
  [RecordShareScope.RADIOLOGY_REFERRALS]: { wired: true, recordTypes: ["radiology_referral"] },
  [RecordShareScope.SHARE_WITH_OTHER_CLINICS]: { wired: false, recordTypes: [] },
};

/** True only for a scope with a wired, enforceable share flow. Anything unknown or unwired is denied (D-47 default-deny). */
export function isRecordShareScopeWired(scope: RecordShareScope | string | null | undefined): scope is RecordShareScope {
  return Boolean(
    scope &&
      Object.prototype.hasOwnProperty.call(RECORD_SHARE_SCOPE_POLICY, scope) &&
      RECORD_SHARE_SCOPE_POLICY[scope as RecordShareScope].wired,
  );
}

/** The scopes a patient can actually be granted today; these are the rows the consent API lists. */
export const WIRED_RECORD_SHARE_SCOPES = RECORD_SHARE_SCOPES.filter((scope) => isRecordShareScopeWired(scope));

export function isRecordShareScope(value: string): value is RecordShareScope {
  return (RECORD_SHARE_SCOPES as readonly string[]).includes(value);
}

/**
 * True when an active (non-revoked) grant exists for a scope that has a wired, enforceable share flow.
 * A row whose scope is known and has no wired flow never authorises anything, even if a legacy write stored granted = true.
 */
export function isActiveShareGrant(
  row: { granted: boolean; revokedAt: Date | null; scope?: RecordShareScope | string | null } | null | undefined,
): boolean {
  if (!row || !row.granted || row.revokedAt) return false;
  if (row.scope !== undefined && row.scope !== null && !isRecordShareScopeWired(row.scope)) return false;
  return true;
}
