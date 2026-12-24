/**
 * G01 lane S12 b (rows R004, R006, R007), Clinic side. Synthetic data only, pure node tests (no database).
 *
 * The Clinic holds provider-originated records; the Marketplace owns booking-intake, analytics and campaign stores. These guards pin the
 * Clinic half of that separation. Each guard has a red-first self-test (the rule or scanner is shown to FAIL on a synthetic violation).
 *
 *  R004 marketplace bookings:
 *    - the Clinic schema defines no Marketplace-owned booking, analytics or campaign store;
 *    - the appointment status events (the only booking feed to Kiorly) carry a closed key set whatever the appointment row holds;
 *    - a provider-originated booking never sends its free-text cancellation reason to Kiorly (only bookings the patient made through Kiorly do).
 *  R006 analytics:
 *    - the set of Clinic production files that talk to Kiorly (base URL or shared secret) is closed: a new egress path fails here until it is
 *      classified against the data-use matrix (the outbox surface is closed separately by contracts-pin.node.test.ts).
 *  R007 campaigns:
 *    - the recall-campaign code has no Kiorly egress;
 *    - an invitation is one patient at a time (every query is scoped to tenant and patient) and its claim carries opaque references only.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { patientMarketplaceAcquisition as pma } from "@kiorly/engines";
import { AppointmentStatus, BookingSource } from "@prisma/client";
import { isMarketplacePatientBooking, clinicCancellationEventMetadata } from "../appointments/kiorly-clinic-cancel";
import { AppointmentOutboxService } from "../messaging/appointment-outbox.service";
import { AcquisitionInviteService } from "../patients/acquisition-invite.service";
import { MarketplaceAcquisitionService } from "../patients/marketplace-acquisition.service";

const SRC = join(__dirname, "..");
const API = join(SRC, "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith(".ts") && !/\.(test|spec)\.ts$/.test(p) && !p.endsWith(".d.ts")) out.push(p);
  }
  return out;
}
const productionFiles = walk(SRC);

/** Keys of `payload` that are not in `allowed`. */
export function unexpectedKeys(payload: Record<string, unknown>, allowed: ReadonlySet<string>): string[] {
  return Object.keys(payload).filter((k) => !allowed.has(k));
}

/** Model names of a Prisma schema text. */
export function modelNames(schema: string): string[] {
  return [...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]);
}

/** Production files (relative to src) that reference the Kiorly base URL or the shared Kiorly secret. */
export function kiorlyEgressFiles(files: Array<{ rel: string; text: string }>): string[] {
  return files
    .filter((f) => /KIORLY_OUTBOX_WEBHOOK_SECRET|KIORLY_API_URL|KIORLY_BASE_URL|marketplaceApiBase\(/.test(f.text))
    .map((f) => f.rel)
    .sort();
}

describe("S12-R004 marketplace bookings stay separate from provider records", () => {
  const MARKETPLACE_OWNED_MODEL = /^(BookingIntent|BookingEvent|KiorlyPatientLink|Growth\w+|Lifecycle\w+|EngagementSend\w*)$/;

  it("the Clinic schema defines no Marketplace-owned booking, analytics or campaign store", () => {
    const names = modelNames(readFileSync(join(API, "prisma/schema.prisma"), "utf8"));
    assert.ok(names.length > 100, "schema parsed");
    assert.deepEqual(names.filter((n) => MARKETPLACE_OWNED_MODEL.test(n)), []);
  });
  it("red-first: the store rule fires on a synthetic Marketplace-owned model", () => {
    const names = modelNames("model Patient {\n id String\n}\nmodel BookingIntent {\n id String\n}\nmodel GrowthEvent {\n id String\n}");
    assert.deepEqual(names.filter((n) => MARKETPLACE_OWNED_MODEL.test(n)), ["BookingIntent", "GrowthEvent"]);
  });

  // The booking feed: whatever the appointment row holds, an event carries ids, statuses, the booking source, times and attribution flags only.
  const ALLOWED = new Set([
    "appointmentId", "clinicId", "previousStatus", "nextStatus", "bookingSource",
    "acquisitionOrigin", "isNewPatientAtBooking", "checkedInAt", "completedAt",
  ]);
  const PRIVATE = { patientName: "Synthetic Person", phone: "+20100SYNTH", notes: "synthetic private note", nationalId: "SYNTH-ID", patientId: "p-synth", diagnosis: "synthetic dx" };
  const harness = () => {
    const events: Array<{ type: string; payload: Record<string, unknown> }> = [];
    const selects: string[][] = [];
    const outbox = { enqueueEvent: async (i: { type: string; payload: Record<string, unknown> }) => { events.push(i); return "e"; } };
    const tx = {
      appointment: {
        findUnique: async (args: { select: Record<string, boolean> }) => {
          selects.push(Object.keys(args.select));
          return { acquisitionOrigin: "PROVIDER_LED", isNewPatientAtBooking: true, checkedInAt: new Date("2027-01-01T10:00:00Z"), ...PRIVATE };
        },
      },
    };
    return { svc: new AppointmentOutboxService(outbox as never), events, selects, tx: tx as never };
  };
  const TRANSITIONS: Array<[AppointmentStatus, AppointmentStatus, boolean]> = [
    [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED, false],
    [AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED, true],
    [AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED, false],
    [AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN, false],
    [AppointmentStatus.CHECKED_IN, AppointmentStatus.COMPLETED, false],
    [AppointmentStatus.CONFIRMED, AppointmentStatus.NO_SHOW, false],
    [AppointmentStatus.CHECKED_IN, AppointmentStatus.CONFIRMED, false],
  ];

  it("every status event, for every booking source, carries only the closed key set and none of the row's private fields", async () => {
    const h = harness();
    let seen = 0;
    for (const source of Object.values(BookingSource)) {
      for (const [previousStatus, nextStatus, cancelledByPatient] of TRANSITIONS) {
        await h.svc.emitStatusChange({ tenantId: "t1", appointmentId: "a1", clinicId: "c1", previousStatus, nextStatus, bookingSource: source, cancelledByPatient }, h.tx);
      }
    }
    for (const e of h.events) {
      seen += 1;
      assert.deepEqual(unexpectedKeys(e.payload, ALLOWED), [], `${e.type} carries a key outside the closed set`);
      const text = JSON.stringify(e.payload);
      for (const v of Object.values(PRIVATE)) assert.ok(!text.includes(v), `${e.type} leaks a private field value`);
    }
    assert.ok(seen >= Object.values(BookingSource).length * TRANSITIONS.length, "every transition produced an event");
    for (const sel of h.selects) assert.ok(sel.every((k) => ["acquisitionOrigin", "isNewPatientAtBooking", "checkedInAt"].includes(k)), `appointment read selects only attribution flags and times, got ${sel.join(",")}`);
  });
  it("red-first: the key rule and the leak rule fire on a synthetic leaking payload", () => {
    assert.deepEqual(unexpectedKeys({ appointmentId: "a", patientName: "x" }, ALLOWED), ["patientName"]);
    assert.ok(JSON.stringify({ appointmentId: "a", note: PRIVATE.notes }).includes(PRIVATE.notes));
  });

  it("a provider-originated booking never sends its free-text cancellation reason to Kiorly; a booking the patient made through Kiorly does", async () => {
    const reason = "synthetic private reason typed by staff";
    for (const source of Object.values(BookingSource)) {
      const h = harness();
      await h.svc.emitStatusChange(
        {
          tenantId: "t1", appointmentId: "a1", clinicId: "c1", previousStatus: AppointmentStatus.CONFIRMED, nextStatus: AppointmentStatus.CANCELLED, bookingSource: source, cancelledByPatient: false,
          metadata: clinicCancellationEventMetadata({ externalReference: null, cancellationReason: reason, depositRefundable: null }),
        },
        h.tx,
      );
      const cancel = h.events.find((e) => e.type === "CANCELLED_BY_CLINIC");
      assert.ok(cancel, `${source} emits the cancellation event`);
      if (isMarketplacePatientBooking(source)) assert.equal(cancel.payload.cancellationReason, reason, `${source}: Kiorly shows the reason to its patient`);
      else assert.ok(!JSON.stringify(cancel.payload).includes(reason), `${source}: provider-originated booking leaks the cancellation reason`);
    }
  });
});

describe("S12-R006 analytics: the Clinic's egress to Kiorly is a closed set", () => {
  // Classified against the data-use matrix (M2 commission provenance, M4 bookings, M7 attribution, M9 invitations): each file is a reviewed flow.
  const CLASSIFIED = [
    "agency-requests/agency-requests.client.ts",
    "growth/provider-links/link-touch.ts",
    "kiorly/attribution-evidence.service.ts",
    "kiorly/commission-collections.service.ts",
    "marketplace/kiorly-connect.service.ts",
    "marketplace/kiorly-front-door.service.ts",
    "messaging/outbox-delivery.service.ts",
    "messaging/outbox-event-types.ts",
    "nurse/vertical-v1.service.ts",
    "nurse/wc-shared-rows.service.ts",
    "onboarding/workflow/provider-application.port.ts",
    "patient-onboarding/kiorly-passport.client.ts",
    "patients/acquisition-invite.service.ts",
  ];
  const files = productionFiles.map((p) => ({ rel: relative(SRC, p), text: readFileSync(p, "utf8") }));

  it("no production file reaches Kiorly outside the classified set (a new path needs a matrix class first)", () => {
    assert.deepEqual(kiorlyEgressFiles(files), CLASSIFIED);
  });
  it("red-first: the scanner reports a synthetic new egress file", () => {
    const withNew = kiorlyEgressFiles([...files, { rel: "reports/export-to-growth.service.ts", text: "const base = process.env.KIORLY_API_URL;" }]);
    assert.ok(withNew.includes("reports/export-to-growth.service.ts"));
    assert.notDeepEqual(withNew, CLASSIFIED);
  });
});

describe("S12-R007 campaigns: no private audience reaches Kiorly", () => {
  it("the recall-campaign code (the Clinic's own campaigns) has no Kiorly egress and enqueues no Kiorly event", () => {
    const recall = files().filter((f) => /recallCampaign|RecallCampaign/.test(f.text));
    assert.ok(recall.length >= 2, "recall campaign code found");
    for (const f of recall) {
      assert.ok(!/OUTBOX_TARGET_MARKETPLACE|OutboxEventService|enqueueEvent\(|breakerFetch\(|marketplaceApiBase\(|KIORLY_API_URL/.test(f.text), `${f.rel} reaches Kiorly`);
    }
  });
  function files() {
    return productionFiles.map((p) => ({ rel: relative(SRC, p), text: readFileSync(p, "utf8") }));
  }

  const SECRET = "clinic-unit-activation-secret!";
  const PHONE = "+201000000777";
  it("an invitation claim carries opaque references only: no raw patient id, phone or date of birth, and a closed key set", async () => {
    const prior = process.env.PATIENT_ACQUISITION_CLAIM_SECRET;
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = SECRET;
    try {
      const prisma = {
        messagingConsent: { count: async () => 1 },
        auditLog: { count: async () => 0, create: async () => ({}) },
        patient: { findFirst: async () => ({ phone: PHONE }) },
      };
      const svc = new MarketplaceAcquisitionService({ isEnabled: async () => true } as never, prisma as never);
      const minted = await svc.mintActivationClaimQuietly({ tenantId: "t-synth", patientId: "patient-synth-1", providerDisplayName: "Nile Clinic", orgRefHash: "org_hash", phoneVerified: true, dob: new Date("1990-01-01") });
      assert.ok(minted);
      const v = pma.verifyActivationClaim(SECRET, minted.token);
      assert.equal(v.ok, true);
      const payload = (v as unknown as { payload: Record<string, unknown> }).payload;
      const CLOSED = new Set(["jti", "exp", "providerDisplayName", "vertical", "marketCode", "orgRef", "patientRef", "recipientBind", "locale", "branchLabel", "v"]);
      assert.deepEqual(unexpectedKeys(payload, CLOSED), []);
      const text = JSON.stringify(payload);
      for (const raw of ["patient-synth-1", "t-synth", PHONE, "1990-01-01"]) assert.ok(!text.includes(raw), `claim leaks ${raw}`);
    } finally {
      if (prior === undefined) delete process.env.PATIENT_ACQUISITION_CLAIM_SECRET;
      else process.env.PATIENT_ACQUISITION_CLAIM_SECRET = prior;
    }
  });

  it("every invitation query is scoped to one tenant and one patient; there is no bulk read, and send stays blocked", async () => {
    const wheres: Array<Record<string, unknown>> = [];
    const row = { id: "i1", state: "AUTHORIZED", expiresAt: new Date(Date.now() + 86_400_000), jti: null };
    const prisma = {
      patient: { findFirst: async () => ({ id: "p1" }) },
      tenant: { findUnique: async () => ({ name: "Nile Clinic", nameAr: "Nile Clinic" }) },
      marketplaceAcquisitionInvite: {
        findMany: async (a: { where: Record<string, unknown> }) => { wheres.push(a.where); return []; },
        findFirst: async (a: { where: Record<string, unknown> }) => { wheres.push(a.where); return row; },
        updateMany: async (a: { where: Record<string, unknown> }) => { wheres.push(a.where); return { count: 1 }; },
        findFirstOrThrow: async () => row,
        create: async (a: { data: Record<string, unknown> }) => { wheres.push(a.data); return row; },
      },
      auditLog: { create: async () => ({}) },
      $transaction: async (fn: (tx: unknown) => unknown) => fn(prisma),
    };
    const marketplace = { mintActivationClaimQuietly: async () => ({ token: "t", jti: "acq_1" }) };
    const svc = new AcquisitionInviteService(prisma as never, { evaluate: async () => ({ effective: true }) } as never, marketplace as never);
    await svc.list("t1", "p1");
    await svc.requestPermission("t1", "p1", "u1");
    await svc.mintAndQueue("t1", "p1", "i1");
    assert.ok(wheres.length >= 3);
    for (const w of wheres) assert.ok(w.tenantId === "t1" && w.patientId === "p1", `unscoped invitation query ${JSON.stringify(w)}`);
    assert.throws(() => svc.dispatchSend(), (e: Error & { code?: string }) => e.code === "INVITE_SEND_DISABLED");
    const publicMethods = Object.getOwnPropertyNames(AcquisitionInviteService.prototype).filter((m) => m !== "constructor" && !m.startsWith("_"));
    assert.deepEqual(publicMethods.filter((m) => /all|bulk|batch|audience|campaign|export/i.test(m)), []);
  });
  it("red-first: the scope rule fires on a synthetic unscoped query", () => {
    const scoped = (w: Record<string, unknown>) => w.tenantId === "t1" && w.patientId === "p1";
    assert.equal(scoped({ tenantId: "t1" }), false);
    assert.equal(scoped({ tenantId: "t1", patientId: "p1" }), true);
  });
});
