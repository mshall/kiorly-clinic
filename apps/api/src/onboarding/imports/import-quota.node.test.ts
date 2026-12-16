import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppointmentStatus, Gender } from "@prisma/client";
import { EntitlementsService } from "../../entitlements/entitlements.service";
import { FREE_FOREVER_LIMITS } from "../../free-forever/free-forever.plan";
import { FreeForeverLimitException, FreeForeverService } from "../../free-forever/free-forever.service";
import { ImportsService } from "./imports.service";
import type { AppointmentImportRow, PatientImportRow } from "./import-validate";

/**
 * S01: Free Forever quotas on onboarding imports.
 *
 * The real FreeForeverService (with its real clinic-local-month `clinicMonth` / `canCreate` rules and the
 * tenant quota advisory lock) is wired into the real ImportsService. Only Prisma is an in-memory fake whose
 * `count` / `createMany` apply the exact `where` clauses the production code passes, and whose
 * `$transaction` snapshots and restores the store when the callback throws (rollback). This makes every
 * assertion below about the production import paths, not about a re-implemented quota.
 */

const CAIRO = "Africa/Cairo";
const TENANT = "t1";
const PATIENT_CAP = FREE_FOREVER_LIMITS.patients;
const APPOINTMENT_CAP = FREE_FOREVER_LIMITS.monthly_appointments;
const JAN = "2027-01-15T10:00:00.000Z";
// 2027-01-31T22:30Z is 2027-02-01 00:30 in Africa/Cairo: February locally, January in UTC.
const FEB_LOCAL = "2027-01-31T22:30:00.000Z";

type FakePatient = { id: string; tenantId: string; deletedAt?: Date | null; mrn?: string; [key: string]: unknown };
type FakeAppointment = { id: string; tenantId: string; startsAt: Date; status: string; [key: string]: unknown };
type Row = Record<string, any>;

function patientsInWhere(patients: FakePatient[], where: Row): FakePatient[] {
  return patients.filter((p) => {
    if (where?.tenantId !== undefined && p.tenantId !== where.tenantId) return false;
    if (where?.deletedAt === null && p.deletedAt != null) return false;
    if (where?.id && p.id !== where.id) return false;
    return true;
  });
}

function appointmentsInWhere(appointments: FakeAppointment[], where: Row): FakeAppointment[] {
  return appointments.filter((a) => {
    if (where?.tenantId !== undefined && a.tenantId !== where.tenantId) return false;
    if (where?.startsAt) {
      if (where.startsAt.gte && a.startsAt.getTime() < where.startsAt.gte.getTime()) return false;
      if (where.startsAt.lt && a.startsAt.getTime() >= where.startsAt.lt.getTime()) return false;
    }
    if (where?.status?.not && a.status === where.status.not) return false;
    return true;
  });
}

type Seed = {
  patients?: FakePatient[];
  appointments?: FakeAppointment[];
  jobs?: Row[];
  outcomes?: Row[];
  active?: boolean;
};

function memoryDb(seed: Seed = {}) {
  const state = {
    patients: (seed.patients ?? []).map((p) => ({ ...p })),
    appointments: (seed.appointments ?? []).map((a) => ({ ...a })),
    jobs: (seed.jobs ?? []).map((j) => ({ ...j })),
    outcomes: (seed.outcomes ?? []).map((o) => ({ ...o })),
    events: [] as Row[],
  };
  const locks: string[] = [];
  const counts = { txPatient: 0, txAppointment: 0 };

  const quotaPrisma = {
    freeForeverEnrolment: { findUnique: async () => (seed.active === false ? null : { status: "ACTIVE" }) },
    clinic: {
      findFirst: async (args: Row) => {
        if (args?.select?.id) return { id: "clinic-1" };
        if (args?.select?.timezone) return { id: "clinic-1", timezone: CAIRO };
        return null;
      },
      count: async () => 1,
    },
    tenant: {
      findFirst: async (args: Row) =>
        args?.select?.storageBytesUsed ? { storageBytesUsed: 0n } : { market: { defaultTimezone: CAIRO } },
    },
    user: { count: async () => 0 },
    employee: { findMany: async () => [] },
  };

  const main: Row = {
    ...quotaPrisma,
    patient: {
      count: async (args: Row) => patientsInWhere(state.patients, args?.where).length,
      findMany: async (args: Row) =>
        state.patients
          .filter((p) => p.tenantId === args?.where?.tenantId && (!args?.where?.mrn?.startsWith || (p.mrn ?? "").startsWith(args.where.mrn.startsWith)))
          .map((p) => ({ mrn: p.mrn ?? "MRN-10000" })),
      findFirst: async (args: Row) => patientsInWhere(state.patients, args?.where)[0] ?? null,
      update: async (args: Row) => {
        const p = state.patients.find((x) => x.id === args?.where?.id);
        if (p) Object.assign(p, args.data);
        return p;
      },
    },
    appointment: {
      count: async (args: Row) => appointmentsInWhere(state.appointments, args?.where).length,
      createMany: async (args: Row) => {
        for (const d of args.data as Row[]) state.appointments.push({ ...d, startsAt: new Date(d.startsAt) } as FakeAppointment);
        return { count: args.data.length };
      },
    },
    importRowOutcome: {
      findMany: async (args: Row) => state.outcomes.filter((o) => o.jobId === args?.where?.jobId).map((o) => ({ ...o })),
      findFirst: async (args: Row) => state.outcomes.find((o) => o.id === args?.where?.id) ?? null,
      updateMany: async (args: Row) => {
        let count = 0;
        for (const o of state.outcomes) {
          if (args?.where?.id && o.id !== args.where.id) continue;
          if (args?.where?.status && o.status !== args.where.status) continue;
          Object.assign(o, args.data);
          count++;
        }
        return { count };
      },
      update: async (args: Row) => {
        const o = state.outcomes.find((x) => x.id === args?.where?.id);
        if (o) Object.assign(o, args.data);
        return o;
      },
      createMany: async (args: Row) => {
        for (const d of args.data as Row[]) state.outcomes.push({ ...d });
        return { count: args.data.length };
      },
    },
    importJob: {
      findFirst: async (args: Row) => state.jobs.find((j) => j.id === args?.where?.id && j.tenantId === args?.where?.tenantId) ?? null,
      findUniqueOrThrow: async (args: Row) => state.jobs.find((j) => j.id === args?.where?.id) ?? null,
      update: async (args: Row) => {
        const j = state.jobs.find((x) => x.id === args?.where?.id);
        if (j) Object.assign(j, args.data);
        return j;
      },
    },
    onboardingEvent: {
      create: async (args: Row) => {
        state.events.push(args.data);
        return args.data;
      },
    },
  };

  // The transaction client sees the same in-memory store; `$transaction` snapshots it and restores on throw.
  const tx: Row = {
    ...quotaPrisma,
    $executeRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => {
      locks.push(String(values[0]));
      return 0;
    },
    patient: {
      count: async (args: Row) => {
        counts.txPatient++;
        return patientsInWhere(state.patients, args?.where).length;
      },
      createMany: async (args: Row) => {
        for (const d of args.data as Row[]) state.patients.push({ deletedAt: null, ...d } as FakePatient);
        return { count: args.data.length };
      },
      create: async (args: Row) => {
        const p = { deletedAt: null, ...args.data, id: args.data.id ?? `new-patient-${state.patients.length + 1}` } as FakePatient;
        state.patients.push(p);
        return args?.select ? { id: p.id } : p;
      },
    },
    appointment: {
      count: async (args: Row) => {
        counts.txAppointment++;
        return appointmentsInWhere(state.appointments, args?.where).length;
      },
      createMany: async (args: Row) => {
        for (const d of args.data as Row[]) state.appointments.push({ ...d, startsAt: new Date(d.startsAt) } as FakeAppointment);
        return { count: args.data.length };
      },
    },
    importRowOutcome: {
      createMany: async (args: Row) => {
        for (const d of args.data as Row[]) state.outcomes.push({ ...d });
        return { count: args.data.length };
      },
    },
    onboardingEvent: main.onboardingEvent,
  };

  main.$transaction = async (fn: (client: Row) => Promise<unknown>) => {
    const snapshot = {
      patients: state.patients.map((p) => ({ ...p })),
      appointments: state.appointments.map((a) => ({ ...a })),
      outcomes: state.outcomes.map((o) => ({ ...o })),
    };
    try {
      return await fn(tx);
    } catch (err) {
      state.patients = snapshot.patients;
      state.appointments = snapshot.appointments;
      state.outcomes = snapshot.outcomes;
      throw err;
    }
  };

  const flags = { isEnabled: async () => true, evaluate: async () => ({ effective: false }) };
  const entitlements = new EntitlementsService(main as never);
  const freeForever = new FreeForeverService(main as never, flags as never, entitlements);
  const audit = { recordEvent: async () => undefined };
  const service = new ImportsService(main as never, audit as never, {} as never, freeForever);
  const svc = service as unknown as {
    commitAppointments(job: Row, rows: AppointmentImportRow[], created: Row): Promise<void>;
    commitPatients(job: Row, rows: PatientImportRow[], created: Row): Promise<number>;
    commitPatientsPlanned(job: Row, rows: PatientImportRow[], created: Row): Promise<number>;
    resolveReview(actor: Row, id: string, rowId: string, body: Row): Promise<Row>;
  };
  return { state, locks, counts, svc };
}

function appointmentsInMonth(count: number, startsAt: string, status = "SCHEDULED", prefix = "existing"): FakeAppointment[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`,
    tenantId: TENANT,
    startsAt: new Date(startsAt),
    status,
  }));
}

function patients(count: number, opts: { deleted?: boolean; start?: number } = {}): FakePatient[] {
  const start = opts.start ?? 0;
  return Array.from({ length: count }, (_, i) => ({
    id: `existing-p-${start + i}`,
    tenantId: TENANT,
    deletedAt: opts.deleted ? new Date("2026-01-01T00:00:00.000Z") : null,
    mrn: `MRN-${String(10000 + start + i).padStart(5, "0")}`,
  }));
}

function appointmentRow(row: number, startsAt: string, status: AppointmentStatus = AppointmentStatus.SCHEDULED): AppointmentImportRow {
  return {
    row,
    patientId: "existing-p-0",
    clinicianId: "clinician-1",
    clinicId: "clinic-1",
    startsAt,
    endsAt: new Date(new Date(startsAt).getTime() + 30 * 60_000).toISOString(),
    status,
    notes: null,
  };
}

function patientRow(row: number, matchPatientId: string | null = null): PatientImportRow {
  return {
    row,
    firstNameEn: "Mona",
    lastNameEn: "Ali",
    firstNameAr: null,
    lastNameAr: null,
    phone: `+2010000${String(row).padStart(5, "0")}`,
    nationalId: null,
    dob: null,
    gender: Gender.UNKNOWN,
    email: null,
    matchPatientId,
  };
}

const apptJob = { id: "job-appt", tenantId: TENANT };
const patientJob = { id: "job-pat", tenantId: TENANT, dedupeMode: "SKIP", planJson: null, createdIdsJson: null };

async function rejectsQuota(promise: Promise<unknown>, resource: "patients" | "monthly_appointments", used: number): Promise<void> {
  await assert.rejects(promise, (e: unknown) => {
    assert.ok(e instanceof FreeForeverLimitException, "expected FreeForeverLimitException");
    assert.equal(e.getStatus(), 402);
    const body = e.getResponse() as { code: string; resource: string; used: number; limit: number };
    assert.equal(body.code, "FREE_FOREVER_LIMIT_REACHED");
    assert.equal(body.resource, resource);
    assert.equal(body.used, used);
    assert.equal(body.limit, resource === "patients" ? PATIENT_CAP : APPOINTMENT_CAP);
    return true;
  });
}

describe("S01 — onboarding appointment imports enforce monthly_appointments", () => {
  it("refuses a chunk that would cross the monthly cap and writes nothing (count + lock run in the transaction)", async () => {
    const h = memoryDb({ appointments: appointmentsInMonth(APPOINTMENT_CAP - 1, JAN) });
    const created: Row = {};
    await rejectsQuota(
      h.svc.commitAppointments(apptJob, [appointmentRow(2, "2027-01-16T10:00:00.000Z"), appointmentRow(3, "2027-01-17T10:00:00.000Z")], created),
      "monthly_appointments",
      APPOINTMENT_CAP - 1,
    );
    assert.equal(h.state.appointments.length, APPOINTMENT_CAP - 1, "no appointment row is left behind");
    assert.equal(created.appointments.length, 0, "nothing recorded as created");
    assert.ok(h.locks.length >= 1, "tenant quota advisory lock was taken");
    assert.deepEqual([...new Set(h.locks)], [`free-forever:${TENANT}`]);
    assert.ok(h.counts.txAppointment >= 1, "usage was counted through the transaction client");
  });

  it("allows new rows up to exactly the monthly cap", async () => {
    const h = memoryDb({ appointments: appointmentsInMonth(APPOINTMENT_CAP - 2, JAN) });
    const created: Row = {};
    await h.svc.commitAppointments(apptJob, [appointmentRow(2, "2027-01-16T10:00:00.000Z"), appointmentRow(3, "2027-01-17T10:00:00.000Z")], created);
    assert.equal(created.appointments.length, 2);
    assert.equal(h.state.appointments.length, APPOINTMENT_CAP);
    assert.equal(appointmentsInWhere(h.state.appointments, { tenantId: TENANT }).length, APPOINTMENT_CAP);
  });

  it("cancelled rows are imported but do not count toward monthly_appointments", async () => {
    const h = memoryDb({ appointments: appointmentsInMonth(APPOINTMENT_CAP - 1, JAN) });
    const created: Row = {};
    // Adding 2 rows but only 1 non-cancelled: 59 + 1 <= 60, so the chunk is accepted.
    await h.svc.commitAppointments(
      apptJob,
      [
        appointmentRow(2, "2027-01-16T10:00:00.000Z", AppointmentStatus.SCHEDULED),
        appointmentRow(3, "2027-01-17T10:00:00.000Z", AppointmentStatus.CANCELLED),
      ],
      created,
    );
    assert.equal(created.appointments.length, 2, "both new rows are written");
    assert.equal(h.state.appointments.length, APPOINTMENT_CAP + 1);
    assert.equal(h.state.appointments.filter((a) => a.status !== "CANCELLED").length, APPOINTMENT_CAP, "only 60 non-cancelled");

    // One more non-cancelled row is now over the cap.
    const created2: Row = {};
    await rejectsQuota(
      h.svc.commitAppointments(apptJob, [appointmentRow(4, "2027-01-18T10:00:00.000Z")], created2),
      "monthly_appointments",
      APPOINTMENT_CAP,
    );
    assert.equal(h.state.appointments.length, APPOINTMENT_CAP + 1);
    assert.equal(created2.appointments.length, 0);
  });

  it("an exhausted month does not block an import into another clinic-local month", async () => {
    const h = memoryDb({ appointments: appointmentsInMonth(APPOINTMENT_CAP, JAN) });
    const created: Row = {};
    // 2027-01-31T22:30Z is 2027-02-01 00:30 in Cairo → February, where usage is 0.
    await h.svc.commitAppointments(apptJob, [appointmentRow(2, FEB_LOCAL)], created);
    assert.equal(created.appointments.length, 1);
    assert.equal(h.state.appointments.length, APPOINTMENT_CAP + 1);
  });

  it("groups new rows by clinic-local month (Africa/Cairo), not by UTC month", async () => {
    // February (Cairo) is already at the cap; a row at 22:30Z on Jan 31 belongs to it and must be refused.
    const exhausted = memoryDb({ appointments: appointmentsInMonth(APPOINTMENT_CAP, "2027-02-10T10:00:00.000Z") });
    const created: Row = {};
    await rejectsQuota(
      exhausted.svc.commitAppointments(apptJob, [appointmentRow(2, FEB_LOCAL)], created),
      "monthly_appointments",
      APPOINTMENT_CAP,
    );
    assert.equal(exhausted.state.appointments.length, APPOINTMENT_CAP);
    // The identical row is allowed when January (the Cairo-local month before it) is the exhausted one,
    // proving the boundary is grouped by clinic-local month rather than by UTC calendar month.
    const januaryFull = memoryDb({ appointments: appointmentsInMonth(APPOINTMENT_CAP, "2027-01-10T10:00:00.000Z") });
    const created2: Row = {};
    await januaryFull.svc.commitAppointments(apptJob, [appointmentRow(2, FEB_LOCAL)], created2);
    assert.equal(created2.appointments.length, 1);
    assert.equal(januaryFull.state.appointments.length, APPOINTMENT_CAP + 1);
  });

  it("a chunk spanning several months is atomic: one full month refuses the whole chunk", async () => {
    // January has room (0/60), February is full (60/60). Both rows are in the same chunk.
    const h = memoryDb({ appointments: appointmentsInMonth(APPOINTMENT_CAP, "2027-02-10T10:00:00.000Z") });
    const created: Row = {};
    await rejectsQuota(
      h.svc.commitAppointments(
        apptJob,
        [appointmentRow(2, "2027-01-16T10:00:00.000Z"), appointmentRow(3, "2027-02-16T10:00:00.000Z")],
        created,
      ),
      "monthly_appointments",
      APPOINTMENT_CAP,
    );
    assert.equal(h.state.appointments.length, APPOINTMENT_CAP, "the January row is rolled back with the rejected chunk");
    assert.equal(created.appointments.length, 0);
  });

  it("no-op when Free Forever is not active: rows are imported without a quota lock", async () => {
    const h = memoryDb({ active: false, appointments: appointmentsInMonth(APPOINTMENT_CAP, JAN) });
    const created: Row = {};
    await h.svc.commitAppointments(apptJob, [appointmentRow(2, "2027-01-16T10:00:00.000Z"), appointmentRow(3, "2027-01-17T10:00:00.000Z")], created);
    assert.equal(created.appointments.length, 2);
    assert.equal(h.state.appointments.length, APPOINTMENT_CAP + 2);
    assert.equal(h.locks.length, 0);
  });
});

describe("S01 — onboarding patient imports enforce patients", () => {
  it("commitPatients refuses when the new rows would cross the patient cap and writes nothing", async () => {
    // 99 active patients + 1 deleted: only the non-deleted ones count (99), so 99 + 2 > 100.
    const h = memoryDb({ patients: [...patients(99), ...patients(1, { deleted: true })] });
    const created: Row = {};
    await rejectsQuota(h.svc.commitPatients(patientJob, [patientRow(2), patientRow(3)], created), "patients", PATIENT_CAP - 1);
    assert.equal(h.state.patients.length, 100, "no patient row was written");
    assert.equal(h.state.patients.filter((p) => p.deletedAt == null).length, 99);
    assert.equal(created.patients.length, 0);
    assert.ok(h.counts.txPatient >= 1, "usage was counted through the transaction client");
    assert.ok(h.locks.length >= 1);
    assert.deepEqual([...new Set(h.locks)], [`free-forever:${TENANT}`]);
  });

  it("commitPatients allows up to the cap and does not count matched (existing) rows as new", async () => {
    // 99 active patients. One matched row (update/skip) + one fresh row: adding 1 → 100, allowed.
    // If the matched row were counted too, adding 2 → 101 would be refused.
    const h = memoryDb({ patients: patients(99) });
    const created: Row = {};
    const merged = await h.svc.commitPatients(patientJob, [patientRow(2, "existing-p-0"), patientRow(3, null)], created);
    assert.equal(merged, 0);
    assert.equal(created.patients?.length, 1, "only the fresh row is created");
    assert.equal(h.state.patients.filter((p) => p.deletedAt == null).length, PATIENT_CAP);
    assert.equal(h.state.patients.length, PATIENT_CAP);

    // At the cap, a single fresh row is refused even when a matched row is present in the same file.
    const created2: Row = {};
    await rejectsQuota(
      h.svc.commitPatients(patientJob, [patientRow(4, "existing-p-1"), patientRow(5, null)], created2),
      "patients",
      PATIENT_CAP,
    );
    assert.equal(h.state.patients.length, PATIENT_CAP);
    assert.equal(created2.patients.length, 0);
  });

  it("commitPatientsPlanned (REVIEW mode) refuses a chunk at the cap and writes neither patients nor ledger rows", async () => {
    const job = { ...patientJob, id: "job-planned", dedupeMode: "REVIEW", planJson: { summary: {}, country: "EG" } };
    const h = memoryDb({ patients: patients(PATIENT_CAP), jobs: [job] });
    const created: Row = { patients: [] };
    await rejectsQuota(h.svc.commitPatientsPlanned(job, [patientRow(2), patientRow(3)], created), "patients", PATIENT_CAP);
    assert.equal(h.state.patients.length, PATIENT_CAP);
    assert.equal(h.state.outcomes.length, 0, "ledger rows are rolled back with the chunk");
    assert.equal(created.patients.length, 0);
  });

  it("commitPatientsPlanned (REVIEW mode) creates patients and ledger rows together when under the cap", async () => {
    const job = { ...patientJob, id: "job-planned", dedupeMode: "REVIEW", planJson: { summary: {}, country: "EG" } };
    const h = memoryDb({ patients: patients(PATIENT_CAP - 2), jobs: [job] });
    const created: Row = { patients: [] };
    await h.svc.commitPatientsPlanned(job, [patientRow(2), patientRow(3)], created);
    assert.equal(created.patients.length, 2);
    assert.equal(h.state.patients.length, PATIENT_CAP);
    assert.equal(h.state.outcomes.length, 2);
    assert.ok(h.locks.length >= 1);
  });

  it("a reviewed row resolved as CREATE enforces the patient cap and leaves the row pending when refused", async () => {
    const job = { ...patientJob, id: "job-review", dedupeMode: "REVIEW", createdIdsJson: null };
    const outcome = {
      id: "row-1",
      tenantId: TENANT,
      jobId: job.id,
      rowNumber: 2,
      action: "CREATE",
      status: "PENDING_REVIEW",
      matchedPatientId: null,
      payload: patientRow(2),
    };
    const h = memoryDb({ patients: patients(PATIENT_CAP), jobs: [job], outcomes: [outcome] });
    await rejectsQuota(
      h.svc.resolveReview({ tenantId: TENANT, userId: "u1" }, job.id, outcome.id, { decision: "CREATE" }),
      "patients",
      PATIENT_CAP,
    );
    assert.equal(h.state.patients.length, PATIENT_CAP, "no patient was created");
    assert.equal(h.state.outcomes[0]!.status, "PENDING_REVIEW", "the review row is restored to pending");
    assert.ok(h.locks.length >= 1);
  });

  it("a reviewed row resolved as CREATE creates the patient when under the cap", async () => {
    const job = { ...patientJob, id: "job-review", dedupeMode: "REVIEW", createdIdsJson: null };
    const outcome = {
      id: "row-1",
      tenantId: TENANT,
      jobId: job.id,
      rowNumber: 2,
      action: "CREATE",
      status: "PENDING_REVIEW",
      matchedPatientId: null,
      payload: patientRow(2),
    };
    const h = memoryDb({ patients: patients(PATIENT_CAP - 1), jobs: [job], outcomes: [outcome] });
    const result = await h.svc.resolveReview({ tenantId: TENANT, userId: "u1" }, job.id, outcome.id, { decision: "CREATE" });
    assert.equal(result.decision, "CREATE");
    assert.ok(result.patientId, "patient id returned");
    assert.equal(h.state.patients.length, PATIENT_CAP);
    assert.equal(h.state.outcomes[0]!.status, "RESOLVED_CREATED");
    assert.equal(h.state.outcomes[0]!.patientId, result.patientId);
  });

  it("no-op when Free Forever is not active: patients are imported without a quota lock", async () => {
    const h = memoryDb({ active: false, patients: patients(PATIENT_CAP) });
    const created: Row = {};
    await h.svc.commitPatients(patientJob, [patientRow(2), patientRow(3)], created);
    assert.equal(created.patients?.length, 2);
    assert.equal(h.state.patients.length, PATIENT_CAP + 2);
    assert.equal(h.locks.length, 0);
  });
});
