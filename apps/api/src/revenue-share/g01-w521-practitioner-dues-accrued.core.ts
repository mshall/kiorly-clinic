/**
 * G01 S15 FG-05 (W521): practitioner share earned in a month and not yet on an approved or paid statement. Pure rules, no database, no writes.
 *
 * Basis: COLLECTED revenue, the same basis the statements use, computed by the very same engine (`computeStatement`). A different basis (billed) is an
 * accountant policy decision and is not made here. The result is an estimate for internal management: it is never added to the approved-and-unpaid
 * figure, and it is not a statutory liability.
 *
 * Per doctor: with no approved or paid statement for the month the accrued amount is the live share; with one, it is only what was collected after the
 * statement locked (live share minus the locked share). A locked share above the live one accrues nothing and is counted, never netted against another
 * doctor. A draft statement can still change, so it does not take a doctor out of the figure.
 */
import { computeStatement, type ShareLine, type ShareRule } from "./revenue-share-engine";

export type DoctorAccrualState = "NOT_ON_STATEMENT" | "DRAFT" | "LOCKED_MATCHED" | "LOCKED_BEHIND" | "LOCKED_ABOVE_LIVE" | "LOCKED_UNREADABLE";

export interface StatementRef {
  clinicianId: string;
  status: string;
  totalsJson: unknown;
}

export interface DoctorAccrual {
  clinicianId: string;
  liveShareMinor: number;
  /** Null when the doctor has no approved or paid statement for the month (or it could not be read). */
  lockedShareMinor: number | null;
  accruedMinor: number;
  state: DoctorAccrualState;
}

export interface MonthAccrual {
  totalMinor: number;
  doctors: DoctorAccrual[];
  /** Net collected on lines no rule matched: the clinic keeps it, it is reported and never turned into a share. */
  unmatchedNetMinor: number;
  lockedAboveLive: number;
  lockedUnreadable: number;
}

const toMinor = (n: number): number => Math.round(n * 100);

function lockedShareMinorOf(totalsJson: unknown): number | null {
  const v = (totalsJson as { doctorShare?: unknown } | null | undefined)?.doctorShare;
  return typeof v === "number" && Number.isFinite(v) ? toMinor(v) : null;
}

export function accruedForMonth(lines: readonly ShareLine[], rules: readonly ShareRule[], statements: readonly StatementRef[]): MonthAccrual {
  const byDoctor = new Map<string, ShareLine[]>();
  for (const l of lines) byDoctor.set(l.clinicianId, [...(byDoctor.get(l.clinicianId) ?? []), l]);
  const locked = new Map<string, StatementRef>();
  const draft = new Set<string>();
  for (const s of statements) {
    if (s.status === "APPROVED" || s.status === "PAID") locked.set(s.clinicianId, s);
    else if (s.status === "DRAFT") draft.add(s.clinicianId);
  }
  const ids = [...new Set<string>([...byDoctor.keys(), ...locked.keys()])].sort();
  const doctors: DoctorAccrual[] = [];
  let totalMinor = 0;
  let unmatchedNetMinor = 0;
  let lockedAboveLive = 0;
  let lockedUnreadable = 0;
  for (const clinicianId of ids) {
    const totals = computeStatement(byDoctor.get(clinicianId) ?? [], [...rules], [], []);
    const liveShareMinor = toMinor(totals.doctorShare);
    unmatchedNetMinor += toMinor(totals.unmatchedNet);
    const lock = locked.get(clinicianId);
    let d: DoctorAccrual;
    if (!lock) {
      d = { clinicianId, liveShareMinor, lockedShareMinor: null, accruedMinor: Math.max(liveShareMinor, 0), state: draft.has(clinicianId) ? "DRAFT" : "NOT_ON_STATEMENT" };
    } else {
      const lockedShareMinor = lockedShareMinorOf(lock.totalsJson);
      if (lockedShareMinor === null) {
        lockedUnreadable += 1;
        d = { clinicianId, liveShareMinor, lockedShareMinor: null, accruedMinor: 0, state: "LOCKED_UNREADABLE" };
      } else if (lockedShareMinor > liveShareMinor) {
        lockedAboveLive += 1;
        d = { clinicianId, liveShareMinor, lockedShareMinor, accruedMinor: 0, state: "LOCKED_ABOVE_LIVE" };
      } else if (lockedShareMinor === liveShareMinor) {
        d = { clinicianId, liveShareMinor, lockedShareMinor, accruedMinor: 0, state: "LOCKED_MATCHED" };
      } else {
        d = { clinicianId, liveShareMinor, lockedShareMinor, accruedMinor: liveShareMinor - lockedShareMinor, state: "LOCKED_BEHIND" };
      }
    }
    totalMinor += d.accruedMinor;
    doctors.push(d);
  }
  return { totalMinor, doctors, unmatchedNetMinor, lockedAboveLive, lockedUnreadable };
}
