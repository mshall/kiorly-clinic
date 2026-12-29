/** Pure summary of what changed between two live-board snapshots (Q-664 / Q-578 F4). */

export type BoardRowLike = {
  appointmentId: string;
  ticketNumber: number | null;
  patientName: string;
  clinicianName: string;
  queueStage: string;
  roomLabel?: string | null;
  openEncounterId?: string | null;
};

export type BoardLike = { waiting: BoardRowLike[]; inExam: BoardRowLike[] };

export type BoardChange = {
  kind: "called" | "visitStarted" | "newWaiting";
  appointmentId: string;
  ticketNumber: number | null;
  patientName: string;
  clinicianName: string;
  roomLabel: string | null;
};

function changeOf(kind: BoardChange["kind"], r: BoardRowLike): BoardChange {
  return {
    kind,
    appointmentId: r.appointmentId,
    ticketNumber: r.ticketNumber ?? null,
    patientName: r.patientName,
    clinicianName: r.clinicianName,
    roomLabel: r.roomLabel ?? null,
  };
}

/**
 * Rows that changed between the previous snapshot `prev` and `next`, in a stable order:
 * called (waiting row now CALLED) → visitStarted (new row in the exam list) → newWaiting (new waiting row).
 * The first load (prev null) and pure removals announce nothing.
 */
export function boardChanges(prev: BoardLike | null, next: BoardLike): BoardChange[] {
  if (!prev) return [];
  const prevWaiting = new Map((prev.waiting ?? []).map((r) => [r.appointmentId, r] as const));
  const prevExam = new Map((prev.inExam ?? []).map((r) => [r.appointmentId, r] as const));
  const prevAll = new Map([...prevWaiting, ...prevExam]);
  const out: BoardChange[] = [];
  for (const r of next.waiting ?? []) {
    const p = prevAll.get(r.appointmentId);
    if (r.queueStage === "CALLED" && (!p || p.queueStage !== "CALLED")) out.push(changeOf("called", r));
  }
  for (const r of next.inExam ?? []) {
    if (!prevExam.has(r.appointmentId)) out.push(changeOf("visitStarted", r));
  }
  for (const r of next.waiting ?? []) {
    if (!prevAll.has(r.appointmentId) && r.queueStage !== "CALLED") out.push(changeOf("newWaiting", r));
  }
  return out;
}
