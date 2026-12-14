/**
 * K1 schedule-change overlap guard (founder, 12 Dec 2026).
 * ON by default; set APPOINTMENT_RESCHEDULE_GUARD=off to disable.
 */
export function isAppointmentRescheduleGuardEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return (env.APPOINTMENT_RESCHEDULE_GUARD ?? "on").trim().toLowerCase() !== "off";
}
