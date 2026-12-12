/**
 * CM12 (clinic.queue_display_v2, launch-locked OFF).
 * Public waiting-room lanes. Tickets, clinician and room only — never a patient name.
 */
export const QUEUE_DISPLAY_FLAG = "clinic.queue_display_v2";

export type QueueDisplayRow = {
  ticketNumber: number | null;
  clinicianName: string;
  roomLabel: string | null;
  queueStage: string | null;
  waitMinutes: number;
  calledAt: string | null;
};

export type QueueDisplayLane = {
  clinicianName: string;
  roomLabel: string | null;
  nowServing: number | null;
  waitingTickets: number[];
  /** Average minutes already waited by tickets still waiting in this lane. */
  estimatedWaitMinutes: number | null;
};

export function queueDisplayLanes(rows: QueueDisplayRow[]): QueueDisplayLane[] {
  const groups = new Map<string, QueueDisplayRow[]>();
  for (const row of rows) {
    if (row.ticketNumber == null || row.queueStage === "IN_EXAM" || row.queueStage === "SKIPPED") continue;
    const key = `${row.clinicianName}\0${row.roomLabel ?? ""}`;
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  const lanes: QueueDisplayLane[] = [];
  for (const list of groups.values()) {
    const called = list
      .filter((r) => r.queueStage === "CALLED" && r.ticketNumber != null)
      .sort((a, b) => (b.calledAt ?? "").localeCompare(a.calledAt ?? "") || (b.ticketNumber ?? 0) - (a.ticketNumber ?? 0));
    const waitingRows = list.filter((r) => r.queueStage == null || r.queueStage === "WAITING");
    const waitingTickets = waitingRows.map((r) => r.ticketNumber!).sort((a, b) => a - b);
    if (!called.length && !waitingTickets.length) continue;
    const estimated = waitingRows.length
      ? Math.round(waitingRows.reduce((sum, r) => sum + r.waitMinutes, 0) / waitingRows.length)
      : null;
    const first = list[0]!;
    lanes.push({
      clinicianName: first.clinicianName,
      roomLabel: first.roomLabel,
      nowServing: called[0]?.ticketNumber ?? null,
      waitingTickets,
      estimatedWaitMinutes: estimated,
    });
  }
  lanes.sort((a, b) => a.clinicianName.localeCompare(b.clinicianName) || (a.roomLabel ?? "").localeCompare(b.roomLabel ?? ""));
  return lanes;
}
