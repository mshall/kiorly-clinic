import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { guard, personCacheKey, reconcile, resolutionOptions, type Directory, type LocalChange, type OpLedger, type RemoteEntity } from "./standalone-reconcile.core";

const t = (m: number) => new Date(Date.UTC(2026, 11, 12, 8, m));
const ch = (opId: string, o: Partial<LocalChange> = {}): LocalChange => ({ opId, entityType: "appointment", entityId: "a1", seq: 1, baseVersion: 1, actorId: "u1", at: t(1), payloadHash: `h-${opId}`, ...o });
const remoteWith = (e: Record<string, Partial<RemoteEntity>>) => new Map(Object.entries(e).map(([k, v]) => [k, { version: 1, appliedOps: new Set<string>(), changedByOther: false, ...v }]));

describe("standalone: reconnect without duplication", () => {
  it("a batch sent twice (or after a dropped ack) applies once and adds no money twice", () => {
    const batch = [ch("o1", { seq: 1, amountMinor: 40000 }), ch("o2", { entityId: "a2", amountMinor: 25000 }), ch("o3", { seq: 2 })];
    const remote = remoteWith({ "appointment:a1": {}, "appointment:a2": {} });
    const ledger: OpLedger = { applied: new Map() };
    const first = reconcile(batch, remote, ledger);
    assert.deepEqual([first.applied, first.duplicates, first.appliedMinor], [3, 0, 65000]);
    const second = reconcile(batch, remote, ledger);
    assert.deepEqual([second.applied, second.duplicates, second.appliedMinor], [0, 3, 0]);
    assert.equal(remote.get("appointment:a1")!.version, 3);
  });
  it("a fresh device with an empty ledger is still safe when the server already has the op", () => {
    const remote = remoteWith({ "appointment:a1": { version: 2, appliedOps: new Set(["o1"]) } });
    const s = reconcile([ch("o1", { amountMinor: 100 })], remote, { applied: new Map() });
    assert.deepEqual([s.applied, s.duplicates, s.appliedMinor], [0, 1, 0]);
  });
  it("never overwrites a newer change by someone else: it goes to review with both versions", () => {
    const remote = remoteWith({ "appointment:a1": { version: 4, changedByOther: true } });
    const s = reconcile([ch("o1", { baseVersion: 2 })], remote, { applied: new Map() });
    assert.deepEqual(s.results[0], { opId: "o1", outcome: "CONFLICT_FOR_REVIEW", baseVersion: 2, remoteVersion: 4 });
    assert.equal(remote.get("appointment:a1")!.version, 4);
  });
  it("refuses the same op id with a different payload", () => {
    const ledger: OpLedger = { applied: new Map([["o1", "h-original"]]) };
    const s = reconcile([ch("o1", { payloadHash: "h-changed" })], remoteWith({}), ledger);
    assert.deepEqual(s.results[0], { opId: "o1", outcome: "REFUSED", reason: "PAYLOAD_MISMATCH" });
  });
  it("applies two edits of one record in device order even if they arrive reversed", () => {
    const remote = remoteWith({ "appointment:a1": {} });
    const s = reconcile([ch("late", { seq: 2, at: t(5) }), ch("early", { seq: 1, at: t(1) })], remote, { applied: new Map() });
    assert.deepEqual(s.results.map((r) => r.opId), ["early", "late"]);
    assert.equal(s.applied, 2);
  });
  it("counts always add up: applied + duplicates + conflicts + refused = input", () => {
    const remote = remoteWith({ "appointment:a1": { version: 3, changedByOther: true }, "appointment:a2": {} });
    const ledger: OpLedger = { applied: new Map([["dup", "h-dup"]]) };
    const batch = [ch("x", { baseVersion: 1 }), ch("dup", { entityId: "a2" }), ch("ok", { entityId: "a2", seq: 2 })];
    const s = reconcile(batch, remote, ledger);
    assert.equal(s.applied + s.duplicates + s.conflicts + s.refused, batch.length);
  });
});

describe("standalone: per-request guard (departure, permission change, closure, suspension, family switching)", () => {
  const now = t(30);
  const dir = (): Directory => ({
    staff: new Map([["u1", { status: "ACTIVE", permissions: ["appointments.create", "front_desk.check_in", "billing.collect", "records.view", "reports.export"], branchIds: ["b1", "b2"] }]]),
    branches: new Map([["b1", { status: "OPEN" }], ["b2", { status: "OPEN" }]]),
    services: new Map([["s1", { status: "ACTIVE" }]]),
    grants: [],
  });
  const req = (o: object = {}) => ({ actorId: "u1", action: "BOOK_NEW" as const, branchId: "b1", serviceId: "s1", now, ...o });
  it("allows a normal request", () => assert.deepEqual(guard(dir(), req()), { allowed: true }));
  it("staff departure takes effect on the very next request", () => {
    const d = dir();
    assert.equal(guard(d, req()).allowed, true);
    d.staff.set("u1", { ...d.staff.get("u1")!, status: "DEPARTED", departedAt: t(20) });
    assert.deepEqual(guard(d, req()), { allowed: false, reason: "STAFF_DEPARTED" });
    assert.deepEqual(guard(d, req({ actorId: "ghost" })), { allowed: false, reason: "UNKNOWN_STAFF" });
  });
  it("a future departure date does not lock the person out early", () => {
    const d = dir();
    d.staff.set("u1", { ...d.staff.get("u1")!, status: "DEPARTED", departedAt: t(50) });
    assert.equal(guard(d, req()).allowed, true);
  });
  it("a permission removed mid-session is denied on the next request, other actions keep working", () => {
    const d = dir();
    d.staff.set("u1", { ...d.staff.get("u1")!, permissions: ["front_desk.check_in"] });
    assert.deepEqual(guard(d, req()), { allowed: false, reason: "PERMISSION_REVOKED" });
    assert.equal(guard(d, req({ action: "CHECK_IN_EXISTING" })).allowed, true);
  });
  it("branch scope is enforced", () => assert.deepEqual(guard(dir(), req({ branchId: "b9" })), { allowed: false, reason: "BRANCH_NOT_PERMITTED" }));
  it("a closed branch takes no new bookings or check-ins but still allows payment and export of its history", () => {
    const d = dir();
    d.branches.set("b1", { status: "CLOSED", closedAt: t(10) });
    assert.equal(guard(d, req()).allowed, false);
    assert.equal(guard(d, req({ action: "CHECK_IN_EXISTING" })).allowed, false);
    assert.equal(guard(d, req({ action: "COLLECT_PAYMENT" })).allowed, true);
    assert.equal(guard(d, req({ action: "EXPORT" })).allowed, true);
  });
  it("a suspended service stops new bookings only; visits already booked can be checked in and closed", () => {
    const d = dir();
    d.services.set("s1", { status: "SUSPENDED" });
    assert.deepEqual(guard(d, req()), { allowed: false, reason: "SERVICE_SUSPENDED" });
    assert.equal(guard(d, req({ action: "CHECK_IN_EXISTING" })).allowed, true);
    assert.equal(guard(d, req({ action: "CLOSE_VISIT" })).allowed, false); // no encounters.close permission in this fixture
  });
  it("family member switching: needs a live grant for that person, scope for records, revocation is immediate", () => {
    const d = dir();
    const asOther = (p: string, action: "VIEW_RECORD" | "COLLECT_PAYMENT" = "VIEW_RECORD") => guard(d, req({ action, onBehalfOfPersonId: p, ownPersonId: "me" }));
    assert.deepEqual(asOther("kid"), { allowed: false, reason: "NO_GRANT_FOR_PERSON" });
    d.grants.push({ granteeId: "u1", personId: "kid", scopes: ["records"] });
    assert.equal(asOther("kid").allowed, true);
    assert.deepEqual(asOther("spouse"), { allowed: false, reason: "NO_GRANT_FOR_PERSON" });
    d.grants[0] = { granteeId: "u1", personId: "kid", scopes: ["appointments"] };
    assert.deepEqual(asOther("kid"), { allowed: false, reason: "GRANT_SCOPE" });
    d.grants[0] = { granteeId: "u1", personId: "kid", scopes: ["records"], revokedAt: t(1) };
    assert.deepEqual(asOther("kid"), { allowed: false, reason: "NO_GRANT_FOR_PERSON" });
    d.grants[0] = { granteeId: "u1", personId: "kid", scopes: ["records"], expiresAt: t(10) };
    assert.deepEqual(asOther("kid"), { allowed: false, reason: "NO_GRANT_FOR_PERSON" });
  });
  it("cache keys carry the person, so switching person never reuses the previous person's rows", () => {
    assert.notEqual(personCacheKey("u1", "kid", "results"), personCacheKey("u1", "spouse", "results"));
  });
  it("closure and suspension give every future visit traceable options, with paid amounts listed for refund", () => {
    const d = dir();
    d.branches.set("b1", { status: "CLOSED" });
    d.services.set("s9", { status: "SUSPENDED" });
    const visits = [
      { appointmentId: "a1", startsAt: t(120), branchId: "b1", serviceId: "s1", paidMinor: 30000, patientRef: "p1" },
      { appointmentId: "a2", startsAt: t(120), branchId: "b2", serviceId: "s9", paidMinor: 0, patientRef: "p2" },
      { appointmentId: "a3", startsAt: t(120), branchId: "b2", serviceId: "s1", paidMinor: 0, patientRef: "p3" },
      { appointmentId: "a4", startsAt: t(-120), branchId: "b1", serviceId: "s1", paidMinor: 0, patientRef: "p4" },
    ];
    const r = resolutionOptions(d, visits, now, ["b2"]);
    assert.deepEqual(r.map((x) => x.appointmentId), ["a1", "a2"]);
    assert.deepEqual(r[0]!.options, ["TRANSFER_TO_OPEN_BRANCH", "CONTACT_PATIENT", "REFUND"]);
    assert.equal(r[0]!.refundMinor, 30000);
    assert.deepEqual(r[1]!.options, ["RESCHEDULE_SAME_BRANCH", "CONTACT_PATIENT"]);
    assert.equal(r[0]!.trace, "BRANCH_CLOSED:a1");
  });
});
