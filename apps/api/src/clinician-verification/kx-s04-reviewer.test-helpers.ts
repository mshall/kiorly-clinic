import { PRIVILEGED_MFA_GRACE_DAYS_MAX } from "../auth/privileged-mfa-enforcement";
/** Test-only: the longest per-account privileged-MFA grace the policy can be configured to (days). */
export function privilegedMfaGraceDays_forTest(): { max: number } { return { max: PRIVILEGED_MFA_GRACE_DAYS_MAX }; }
