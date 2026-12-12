import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildInbox, canCorrect, requestRetry, trackHandoff, type HandoffRecord, type InboxSources, type RetryLedger } from "./exceptions-inbox.core";
import { queryWorklist, type Actor } from "./worklist.core";

const now = new Date("2026-12-12T10:00:00Z");
const H = 3_600_000;
const D = 24 * H;
const empty: InboxSources = { branchId: "b1", now, visits: [], reports: [], orders: [], refunds: [], reminders: [], balances: [], handoffs: [] };
const sources = (o: Partial<InboxSources>): InboxSources => ({ ...empty, ...o });

describe("inbox: six exception kinds", () => {
  const all = sources({
    visits: [
      { id: "v1", startsAt: new Date(now.getTime() + 3 * H), status: "SCHEDULED", confirmedAt: null, patientLabel: "Mona", version: 1 },
      { id: "v2", startsAt: new Date(now.getTime() + 3 * H), status: "SCHEDULED", confirmedAt: now, patientLabel: "Confirmed", version: 1 },
      { id: "v3", startsAt: new Date(now.getTime() + 60 * H), status: "SCHEDULED", confirmedAt: null, patientLabel: "Too far", version: 1 },
      { id: "v4", startsAt: new Date(now.getTime() + 3 * H), status: "CANCELLED", confirmedAt: null, patientLabel: "Cancelled", version: 1 },
    ],
    reports: [
      { id: "r1", dueAt: new Date(now.getTime() - H), reviewedAt: null, reviewerId: "dr1", patientLabel: "A", version: 1 },
      { id: "r2", dueAt: new Date(now.getTime() - H), reviewedAt: now, reviewerId: "dr1", patientLabel: "B", version: 1 },
      { id: "r3", dueAt: new Date(now.getTime() - H), reviewedAt: now, reviewerId: "dr1", amendedUnacknowledged: true, patientLabel: "C", version: 2 },
      { id: "r4", dueAt: new Date(now.getTime() + H), reviewedAt: null, reviewerId: null, patientLabel: "D", version: 1 },
    ],
    orders: [
      { id: "o1", placedAt: new Date(now.getTime() - 2 * D), dueAt: new Date(now.getTime() - D), fulfilledQty: 0, orderedQty: 5, ownerId: null, label: "Gloves", version: 1 },
      { id: "o2", placedAt: new Date(now.getTime() - 2 * D), dueAt: new Date(now.getTime() - D), fulfilledQty: 5, orderedQty: 5, ownerId: null, label: "Filled", version: 1 },
      { id: "o3", placedAt: new Date(now.getTime() - 2 * D), dueAt: new Date(now.getTime() - D), fulfilledQty: 2, orderedQty: 5, cancelled: true, ownerId: null, label: "Cancelled", version: 1 },
    ],
    refunds: [
      { id: "f1", requestedAt: new Date(now.getTime() - 3 * D), status: "PENDING", amountMinor: 20000, patientLabel: "E", version: 1 },
      { id: "f2", requestedAt: new Date(now.getTime() - D), status: "COMPLETED", amountMinor: 20000, patientLabel: "F", version: 1 },
    ],
    reminders: [
      { id: "m1", scheduledFor: new Date(now.getTime() - H), status: "FAILED", attempts: 1, lastAttemptAt: new Date(now.getTime() - H), failureCode: "NO_ROUTE", patientLabel: "G", version: 1 },
      { id: "m2", scheduledFor: new Date(now.getTime() - H), status: "SENT", attempts: 1, lastAttemptAt: now, patientLabel: "H", version: 1 },
    ],
    balances: [
      { id: "p1", openMinor: 50000, since: new Date(now.getTime() - 10 * D), patientLabel: "I", version: 1 },
      { id: "p2", openMinor: 50000, since: new Date(now.getTime() - 2 * D), patientLabel: "J", version: 1 },
      { id: "p3", openMinor: 0, since: new Date(now.getTime() - 20 * D), patientLabel: "K", version: 1 },
    ],
    handoffs: [
      { key: "ref1:OVERDUE:ACCEPTED", ref: "ref1", kind: "OVERDUE_HANDOFF", ownerRole: "performing_team", severity: "MEDIUM", stage: "ACCEPTED", dueAt: now, status: "OPEN", claimedBy: null, replays: 0 },
      { key: "ref2:NOTIFY:1", ref: "ref2", kind: "NOTIFICATION_FAILED", ownerRole: "ops_admin", severity: "MEDIUM", stage: "PATIENT_NOTIFIED", dueAt: now, status: "OPEN", claimedBy: null, replays: 1 },
      { key: "ref3:X", ref: "ref3", kind: "MISSING_EVENT", ownerRole: "ops_admin", severity: "MEDIUM", stage: "SCHEDULED", dueAt: now, status: "RESOLVED", claimedBy: "u1", replays: 0 },
    ],
  });
  const inbox = buildInbox(all);
  it("includes exactly the open causes of the six kinds plus the continuity queue, and nothing already fixed", () => {
    const kinds = inbox.map((i) => i.kind.concat(":", i.id.split(":")[1]!)).sort();
    assert.deepEqual(kinds, [
      "FAILED_REMINDER:m1", "HANDOFF_EXCEPTION:ref1", "HANDOFF_NOTIFICATION_FAILED:ref2", "OVERDUE_REPORT:r1", "OVERDUE_REPORT:r3", "PENDING_REFUND:f1", "UNCONFIRMED_VISIT:v1", "UNFILLED_ORDER:o1", "UNPAID_BALANCE:p1",
    ]);
  });
  it("every row has an owner role, a due time, a priority, a reason and a drill-down", () => {
    for (const i of inbox) {
      assert.ok(i.ownerRole, i.id);
      assert.ok(i.dueAt, i.id);
      assert.ok(i.reason, i.id);
      assert.ok(i.drilldown?.route, i.id);
    }
    assert.equal(inbox.find((i) => i.id.startsWith("OVERDUE_REPORT:r3"))!.priority, "URGENT");
    assert.equal(inbox.find((i) => i.id.startsWith("OVERDUE_REPORT:r1"))!.ownerId, "dr1");
  });
  it("is stable: building twice gives the same rows", () => {
    assert.deepEqual(buildInbox(all), inbox);
  });
  it("works with the shared worklist query: unassigned and by kind", () => {
    const actor: Actor = { userId: "u", role: "receptionist", branchIds: ["b1"], permissions: [] };
    const r = queryWorklist(inbox, actor, { now, filters: { kinds: ["UNPAID_BALANCE", "PENDING_REFUND"] } });
    assert.equal(r.total, 2);
  });
});

describe("inbox: idempotent retry with explicit permission", () => {
  const actor = { branchIds: ["b1"], permissions: ["worklist.retry", "inbox.reminders", "inbox.handoffs"] };
  it("same client key never sends twice, even if the record moved on", () => {
    const ledger: RetryLedger = new Map();
    const rec = { attempts: 1, lastAttemptAt: new Date(now.getTime() - H) };
    const a = requestRetry("FAILED_REMINDER", "b1", actor, rec, "k1", ledger, now);
    assert.deepEqual([a.status, a.attempt, a.replayed], ["SENT_REQUEST", 2, false]);
    const b = requestRetry("FAILED_REMINDER", "b1", actor, { attempts: 2, lastAttemptAt: now }, "k1", ledger, now);
    assert.deepEqual([b.status, b.attempt, b.replayed], ["SENT_REQUEST", 2, true]);
  });
  it("refuses: no key, out of scope, not retryable, no permission, cap reached, too soon", () => {
    const L: RetryLedger = new Map();
    const rec = { attempts: 1, lastAttemptAt: new Date(now.getTime() - H) };
    assert.equal(requestRetry("FAILED_REMINDER", "b1", actor, rec, "", L, now).reason, "KEY_REQUIRED");
    assert.equal(requestRetry("FAILED_REMINDER", "b2", actor, rec, "k2", L, now).reason, "OUT_OF_SCOPE");
    assert.equal(requestRetry("PENDING_REFUND", "b1", actor, rec, "k3", L, now).reason, "NOT_RETRYABLE");
    assert.equal(requestRetry("FAILED_REMINDER", "b1", { ...actor, permissions: ["inbox.reminders"] }, rec, "k4", L, now).reason, "MISSING_PERMISSION");
    assert.equal(requestRetry("FAILED_REMINDER", "b1", actor, { attempts: 3, lastAttemptAt: null }, "k5", L, now).reason, "CAP_REACHED");
    const soon = requestRetry("FAILED_REMINDER", "b1", actor, { attempts: 1, lastAttemptAt: new Date(now.getTime() - 5 * 60_000) }, "k6", L, now);
    assert.equal(soon.reason, "TOO_SOON");
    assert.equal(soon.nextAllowedAt!.toISOString(), "2026-12-12T10:25:00.000Z");
    assert.equal(L.has(""), false);
  });
});

describe("handoff tracking", () => {
  const base: HandoffRecord = { id: "h1", kind: "LAB_ORDER", sender: { type: "FACILITY", id: "clinic" }, recipient: { type: "FACILITY", id: "lab" }, state: "SENT", ownerId: "u1", ownerRole: "receptionist", sentAt: new Date(now.getTime() - 2 * H), lastConfirmedAt: null, acceptWithinHours: 4, progressWithinHours: 24 };
  it("reports elapsed time, last confirmed update and the responsible owner", () => {
    const t = trackHandoff(base, now);
    assert.equal(t.elapsedMinutes, 120);
    assert.equal(t.minutesSinceConfirmed, null);
    assert.equal(t.health, "ON_TRACK");
    assert.deepEqual(t.safeActions, []);
    assert.equal(t.responsible.ownerId, "u1");
  });
  it("sent and not accepted in time offers resend of the SAME message, phone confirmation, reroute, reassign", () => {
    const t = trackHandoff({ ...base, sentAt: new Date(now.getTime() - 6 * H) }, now);
    assert.equal(t.health, "AWAITING_ACCEPTANCE_OVERDUE");
    assert.deepEqual(t.safeActions, ["RESEND_SAME_MESSAGE", "RECORD_PHONE_CONFIRMATION", "REROUTE_TO_ANOTHER_RECIPIENT", "REASSIGN_OWNER"]);
  });
  it("declined needs action and never offers to mark it done", () => {
    const t = trackHandoff({ ...base, state: "DECLINED", lastConfirmedAt: new Date(now.getTime() - H) }, now);
    assert.equal(t.health, "DECLINED_NEEDS_ACTION");
    assert.ok(!t.safeActions.includes("CLOSE_AS_DONE_ELSEWHERE"));
    assert.equal(t.minutesSinceConfirmed, 60);
  });
  it("accepted then silent is stale from the LAST CONFIRMATION, not from the send", () => {
    const fresh = trackHandoff({ ...base, state: "ACCEPTED", sentAt: new Date(now.getTime() - 50 * H), lastConfirmedAt: new Date(now.getTime() - 2 * H) }, now);
    assert.equal(fresh.health, "ON_TRACK");
    const stale = trackHandoff({ ...base, state: "ACCEPTED", sentAt: new Date(now.getTime() - 50 * H), lastConfirmedAt: new Date(now.getTime() - 30 * H) }, now);
    assert.equal(stale.health, "STALE_AFTER_ACCEPT");
    assert.deepEqual(stale.safeActions, ["ASK_FOR_UPDATE", "RECORD_PHONE_CONFIRMATION", "REASSIGN_OWNER", "CLOSE_AS_DONE_ELSEWHERE"]);
  });
  it("an open handoff with nobody accountable is itself flagged", () => {
    const t = trackHandoff({ ...base, ownerId: null, ownerRole: null }, now);
    assert.equal(t.health, "NO_OWNER");
    assert.deepEqual(t.safeActions, ["REASSIGN_OWNER"]);
  });
  it("completed has no actions; corrective actions need their own permission in the right branch", () => {
    assert.equal(trackHandoff({ ...base, state: "COMPLETED" }, now).health, "DONE");
    const actor = { branchIds: ["b1"], permissions: ["inbox.handoffs"] };
    assert.equal(canCorrect("ASK_FOR_UPDATE", "b1", actor), true);
    assert.equal(canCorrect("ASK_FOR_UPDATE", "b2", actor), false);
    assert.equal(canCorrect("CLOSE_AS_DONE_ELSEWHERE", "b1", actor), false);
    assert.equal(canCorrect("REROUTE_TO_ANOTHER_RECIPIENT", "b1", { ...actor, permissions: ["handoff.reroute"] }), true);
  });
});
