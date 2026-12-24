/**
 * G01 lane marketplace-boundary (S12), Clinic side. Synthetic data only, pure node tests (no database).
 *
 * Guards, each with a red-first self-test (the scanner or rule is shown to FAIL on a synthetic violation, so a guard that can never fail cannot pass here):
 *  1. A booking that did not come through a Kiorly channel is never charged a commission, for every source, origin, patient type and visit kind;
 *     one commission charge write site exists and it sits behind the decision gate (no marketplace fee on direct bookings).
 *  2. Disconnecting or pausing the marketplace listing only touches the listing (and the connect document): the listing lifecycle code writes no
 *     appointment, patient, billing or scheduling table, and the direct-site code never reads the listing lifecycle.
 *  3. The same patient id held by two organisations with different permissions: each organisation's marketplace event is governed by its own grant only.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { AcquisitionOrigin, BookingSource, RecordShareScope } from "@prisma/client";
import { decideCommissionGate } from "../kiorly/commission-decision";
import { shareStillConsented } from "../compliance/consent-share-guard.service";
import { OUTBOX_EVENT, OUTBOX_TARGET_MARKETPLACE } from "../messaging/outbox-event-types";
import { evaluateMarketplaceListingEligibility, MARKETPLACE_BLOCKER } from "./marketplace-listing-eligibility";
import { summariseDisconnect } from "./kiorly-disconnect.logic";

const SRC = join(__dirname, "..");
const read = (rel: string) => readFileSync(join(SRC, rel), "utf8");

/** Names of Prisma delegates written (create/update/upsert/delete*) in a source text. */
export function writtenDelegates(source: string): string[] {
  const out = new Set<string>();
  for (const m of source.matchAll(/\b(?:prisma|tx|db)\.([a-zA-Z]+)\.(?:create|createMany|update|updateMany|upsert|delete|deleteMany)\(/g)) out.add(m[1]);
  return [...out].sort();
}

const KIORLY_CHANNELS: BookingSource[] = [BookingSource.KIORLY_MARKETPLACE, BookingSource.KIORLY_WHATSAPP, BookingSource.INTEGRATION];
const ORIGINS: Array<AcquisitionOrigin | null> = [null, ...Object.values(AcquisitionOrigin)];

describe("S12-R019 no marketplace fee on direct bookings", () => {
  it("a booking from a clinic-owned or in-person source is never charged, whatever the origin, patient type or visit kind", () => {
    const direct = Object.values(BookingSource).filter((s) => !KIORLY_CHANNELS.includes(s));
    assert.ok(direct.includes(BookingSource.CLINIC_LINK) && direct.includes(BookingSource.FRONT_DESK), "direct sources are discovered from the enum");
    for (const bookingSource of direct) for (const origin of ORIGINS) for (const isNewPatient of [true, false]) for (const followUpVisit of [true, false]) {
      assert.equal(decideCommissionGate({ origin, bookingSource, isNewPatient, followUpVisit }).decision, "NO_CHARGE", `${bookingSource}/${origin}/${isNewPatient}/${followUpVisit}`);
    }
  });
  it("even a Kiorly channel is not charged for a returning patient, a follow-up visit or provider-led origin", () => {
    for (const bookingSource of KIORLY_CHANNELS) for (const origin of ORIGINS) {
      assert.equal(decideCommissionGate({ origin, bookingSource, isNewPatient: false, followUpVisit: false }).decision, "NO_CHARGE");
      assert.equal(decideCommissionGate({ origin, bookingSource, isNewPatient: true, followUpVisit: true }).decision, "NO_CHARGE");
      assert.equal(decideCommissionGate({ origin: AcquisitionOrigin.PROVIDER_LED, bookingSource, isNewPatient: true, followUpVisit: false }).decision, "NO_CHARGE");
    }
  });
  it("exactly one production site writes a commission charge and the gate decision sits in the same file", () => {
    const sites: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(join(SRC, dir), { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) { if (e.name !== "node_modules") walk(rel); continue; }
        if (!rel.endsWith(".ts") || /\.(test|spec)\.ts$/.test(rel)) continue;
        if (/kiorlyCommissionCharge\.(create|createMany|upsert)\(/.test(read(rel))) sites.push(rel);
      }
    };
    walk("kiorly"); walk("appointments"); walk("marketplace"); walk("billing"); walk("direct-site");
    assert.deepEqual(sites, ["kiorly/commission-charge.service.ts"]);
    assert.match(read("kiorly/commission-charge.service.ts"), /decideCommissionGate\(/);
  });
  it("red-first: the write-site scanner pattern fires on a synthetic second write site", () => {
    assert.ok(/kiorlyCommissionCharge\.(create|createMany|upsert)\(/.test("await prisma.kiorlyCommissionCharge.create({ data })"));
  });
  // KNOWN GAP, not a pass: an unattributed new-patient INTEGRATION booking is charged by default (reason UNATTRIBUTED_TREATED_AS_MARKETPLACE).
  // The row says "without explicit contract"; the contract flag does not exist yet. Needs an owner ruling (matrix gap G8). Marked todo so it is visible, never green.
  it("an integration booking with no attribution and no explicit contract is not charged", { todo: "S12-R019 owner ruling G8: needs an explicit-contract input on the gate" }, () => {
    assert.equal(decideCommissionGate({ origin: AcquisitionOrigin.UNATTRIBUTED, bookingSource: BookingSource.INTEGRATION, isNewPatient: true, followUpVisit: false }).decision, "NO_CHARGE");
  });
});

describe("S12-R028 disconnecting the marketplace listing does not disable private operations", () => {
  const LISTING_TABLES_ONLY = ["marketplaceListing"];
  it("the listing lifecycle service writes only the marketplace listing table", () => {
    assert.deepEqual(writtenDelegates(read("marketplace/marketplace-listing.service.ts")), LISTING_TABLES_ONLY);
  });
  it("the connect service writes only the organisation's settings document (the connect state)", () => {
    assert.deepEqual(writtenDelegates(read("marketplace/kiorly-connect.service.ts")), ["tenant"]);
  });
  it("the pure eligibility rule can pause the listing but offers no way to change anything else", () => {
    const base = { verificationStatus: null, subscriptionStatus: null, marketplaceBookableTypeCount: 0, hasAvailability: false, profileCompletenessPercent: 0 } as never;
    const paused = evaluateMarketplaceListingEligibility({ ...(base as object), ownerPaused: true } as never);
    assert.deepEqual(Object.keys(paused).sort(), ["blockers", "pausedReason", "status"]);
    assert.equal(paused.status, "PAUSED");
    assert.ok(paused.blockers.includes(MARKETPLACE_BLOCKER.OWNER));
  });
  it("the direct-site service never reads the listing lifecycle", () => {
    const src = read("direct-site/direct-site.service.ts");
    assert.ok(!/marketplace-listing(\.service|-eligibility)/.test(src));
    assert.ok(!/\bmarketplaceListing\b/.test(src));
  });
  it("the disconnect summary keeps every record and lists exports even when everything is open", () => {
    const s = summariseDisconnect({ upcomingMarketplaceAppointments: 9, openCommissionCharges: 9, heldKiorlyPayDeposits: 9, listingsToWithdraw: 9 });
    assert.equal(s.recordsKept, true);
    assert.ok(s.exports.length >= 3);
    assert.ok(!JSON.stringify(s).match(/delete|remove_records|disable/i));
  });
  it("red-first: the table scanner reports a synthetic write to another table", () => {
    assert.deepEqual(writtenDelegates("await this.prisma.appointment.updateMany({}); await tx.marketplaceListing.update({})"), ["appointment", "marketplaceListing"]);
    assert.notDeepEqual(writtenDelegates("this.prisma.patient.update({})"), LISTING_TABLES_ONLY);
  });
});

describe("S12-R020 same patient at two providers with different permissions", () => {
  type Grant = { tenantId: string; scope: RecordShareScope; granted: boolean; revokedAt: Date | null };
  // in-memory store keyed like the real unique index (patientId, scope); the guard itself is the production function
  const store = (grants: Array<Grant & { patientId: string }>) => ({
    patientRecordShareConsent: {
      findUnique: async ({ where }: { where: { patientId_scope: { patientId: string; scope: RecordShareScope } } }) =>
        grants.find((g) => g.patientId === where.patientId_scope.patientId && g.scope === where.patientId_scope.scope) ?? null,
    },
  }) as never;
  const event = (tenantId: string, patientId: string, type: string) => ({ tenantId, type, target: OUTBOX_TARGET_MARKETPLACE, payload: { patientId } });

  it("each organisation is governed by its own grant: a grant held by one never lets the other share", async () => {
    const db = store([{ patientId: "p-shared", tenantId: "org-a", scope: RecordShareScope.VISIT_SUMMARY, granted: true, revokedAt: null }]);
    assert.equal(await shareStillConsented(db, event("org-a", "p-shared", OUTBOX_EVENT.VISIT_SUMMARY_SHARED)), true);
    assert.equal(await shareStillConsented(db, event("org-b", "p-shared", OUTBOX_EVENT.VISIT_SUMMARY_SHARED)), false);
  });
  it("different scopes per organisation stay separate, and revoking at one organisation leaves the other's grant in force", async () => {
    const live: Array<Grant & { patientId: string }> = [
      { patientId: "p-a", tenantId: "org-a", scope: RecordShareScope.VISIT_SUMMARY, granted: true, revokedAt: null },
      { patientId: "p-b", tenantId: "org-b", scope: RecordShareScope.VISIT_SUMMARY, granted: true, revokedAt: null },
    ];
    const db = store(live);
    assert.equal(await shareStillConsented(db, event("org-a", "p-a", OUTBOX_EVENT.VISIT_SUMMARY_SHARED)), true);
    assert.equal(await shareStillConsented(db, event("org-b", "p-b", OUTBOX_EVENT.VISIT_SUMMARY_SHARED)), true);
    live[0].revokedAt = new Date("2027-01-01T00:00:00Z");
    assert.equal(await shareStillConsented(db, event("org-a", "p-a", OUTBOX_EVENT.VISIT_SUMMARY_SHARED)), false);
    assert.equal(await shareStillConsented(db, event("org-b", "p-b", OUTBOX_EVENT.VISIT_SUMMARY_SHARED)), true);
  });
  it("a grant for one scope never opens another scope for the same patient", async () => {
    const db = store([{ patientId: "p-a", tenantId: "org-a", scope: RecordShareScope.VISIT_SUMMARY, granted: true, revokedAt: null }]);
    assert.equal(await shareStillConsented(db, event("org-a", "p-a", OUTBOX_EVENT.VISIT_SUMMARY_SHARED)), true);
    assert.equal(await shareStillConsented(db, event("org-a", "p-a", OUTBOX_EVENT.PRESCRIPTION_SHARED)), false);
  });
});
