/**
 * D-47 (record-type / purpose-based access, default-deny): record-share scope policy and the dispatch guard.
 *
 * The only scope with no enforceable flow is SHARE_WITH_OTHER_CLINICS (no outbox event, no scoped record set, no expiry):
 *  - it cannot be granted (see the D5 case in e19-consent-parity.integration.test.ts for the service path);
 *  - a legacy stored row never counts as active;
 *  - the dispatch guard refuses any event that claims it, even under another event type;
 *  - revoking it cancels any queued event that claims it.
 * Wired scopes keep their existing behaviour: active, same-tenant grant for that exact scope is required.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RecordShareScope } from "@prisma/client";
import {
  isActiveShareGrant,
  isRecordShareScopeWired,
  RECORD_SHARE_SCOPES,
  RECORD_SHARE_SCOPE_POLICY,
  WIRED_RECORD_SHARE_SCOPES,
} from "./record-share.scopes";
import {
  cancelQueuedSharesOnRevoke,
  claimedRecordShareScope,
  governingScopeOf,
  SHARE_SCOPE_EVENT_TYPES,
  shareScopeClaimAllows,
  shareStillConsented,
} from "../compliance/consent-share-guard.service";
import { OUTBOX_EVENT, OUTBOX_STATUS, OUTBOX_TARGET_MARKETPLACE } from "../messaging/outbox-event-types";

const OTHER_CLINICS = RecordShareScope.SHARE_WITH_OTHER_CLINICS;

type GrantRow = { tenantId: string; scope: RecordShareScope; granted: boolean; revokedAt: Date | null };
const reader = (grant: GrantRow | null) =>
  ({ patientRecordShareConsent: { findUnique: async () => grant } }) as never;

describe("D-47 record-share scope policy", () => {
  it("marks SHARE_WITH_OTHER_CLINICS unwired (no record types) and keeps the four wired scopes grantable", () => {
    assert.deepEqual([...WIRED_RECORD_SHARE_SCOPES], [
      RecordShareScope.VISIT_SUMMARY,
      RecordShareScope.PRESCRIPTIONS,
      RecordShareScope.LAB_RESULTS,
      RecordShareScope.RADIOLOGY_REFERRALS,
    ]);
    assert.equal(RECORD_SHARE_SCOPE_POLICY[OTHER_CLINICS].wired, false);
    assert.deepEqual([...RECORD_SHARE_SCOPE_POLICY[OTHER_CLINICS].recordTypes], []);
    assert.equal(isRecordShareScopeWired(OTHER_CLINICS), false);
    for (const scope of WIRED_RECORD_SHARE_SCOPES) {
      assert.equal(RECORD_SHARE_SCOPE_POLICY[scope].wired, true, scope);
      assert.ok(RECORD_SHARE_SCOPE_POLICY[scope].recordTypes.length > 0, `${scope} must name the record types it shares`);
    }
    // Every scope in the enum has an explicit policy; unknown / empty values are never wired.
    for (const scope of RECORD_SHARE_SCOPES) assert.ok(scope in RECORD_SHARE_SCOPE_POLICY, scope);
    assert.equal(isRecordShareScopeWired("NOT_A_SCOPE"), false);
    assert.equal(isRecordShareScopeWired(""), false);
    assert.equal(isRecordShareScopeWired(null), false);
    assert.equal(isRecordShareScopeWired(undefined), false);
  });

  it("a scope is wired if and only if it governs at least one outbox event; SHARE_WITH_OTHER_CLINICS governs none", () => {
    assert.deepEqual([...SHARE_SCOPE_EVENT_TYPES[OTHER_CLINICS]], []);
    for (const scope of RECORD_SHARE_SCOPES) {
      const types = SHARE_SCOPE_EVENT_TYPES[scope];
      assert.equal(types.length > 0, isRecordShareScopeWired(scope), scope);
      for (const type of types) {
        assert.equal(governingScopeOf(type), scope, `${type} -> ${scope}`);
        assert.ok(Object.values(OUTBOX_EVENT).includes(type as never), `${type} is a known outbox event`);
      }
    }
  });
});

describe("D-47 isActiveShareGrant", () => {
  it("a legacy granted row on an unwired scope never authorises anything", () => {
    assert.equal(isActiveShareGrant({ granted: true, revokedAt: null, scope: OTHER_CLINICS }), false);
    assert.equal(isActiveShareGrant({ granted: true, revokedAt: null, scope: RecordShareScope.VISIT_SUMMARY }), true);
  });

  it("granted and not revoked is required; unknown scopes are denied", () => {
    assert.equal(isActiveShareGrant(null), false);
    assert.equal(isActiveShareGrant({ granted: false, revokedAt: null, scope: RecordShareScope.VISIT_SUMMARY }), false);
    assert.equal(isActiveShareGrant({ granted: true, revokedAt: new Date(), scope: RecordShareScope.VISIT_SUMMARY }), false);
    assert.equal(isActiveShareGrant({ granted: true, revokedAt: null, scope: "NOT_A_SCOPE" }), false);
    // Callers that only pass the structural fields keep working (no scope to check).
    assert.equal(isActiveShareGrant({ granted: true, revokedAt: null }), true);
    assert.equal(isActiveShareGrant({ granted: true, revokedAt: new Date() }), false);
  });
});

describe("D-47 dispatch guard: scope/purpose claim (default-deny)", () => {
  it("reads a record-share scope claim from payload.scope and ignores unrelated values", () => {
    assert.equal(claimedRecordShareScope({ scope: RecordShareScope.VISIT_SUMMARY }), RecordShareScope.VISIT_SUMMARY);
    assert.equal(claimedRecordShareScope({ scope: OTHER_CLINICS }), OTHER_CLINICS);
    assert.equal(claimedRecordShareScope({ scope: "organization" }), null);
    assert.equal(claimedRecordShareScope({}), null);
    assert.equal(claimedRecordShareScope(null), null);
  });

  it("wired governing scope: no claim or the same claim is allowed, any other claim is denied", () => {
    assert.equal(shareScopeClaimAllows(RecordShareScope.VISIT_SUMMARY, { patientId: "p1" }), true);
    assert.equal(shareScopeClaimAllows(RecordShareScope.VISIT_SUMMARY, { patientId: "p1", scope: "VISIT_SUMMARY" }), true);
    assert.equal(shareScopeClaimAllows(RecordShareScope.VISIT_SUMMARY, { patientId: "p1", scope: "PRESCRIPTIONS" }), false);
    assert.equal(shareScopeClaimAllows(RecordShareScope.VISIT_SUMMARY, { patientId: "p1", scope: OTHER_CLINICS }), false);
    assert.equal(shareScopeClaimAllows(RecordShareScope.VISIT_SUMMARY, { patientId: "p1", scope: "SOMETHING_ELSE" }), false);
  });

  it("an unwired governing scope is denied with or without a claim", () => {
    assert.equal(shareScopeClaimAllows(OTHER_CLINICS, { patientId: "p1" }), false);
    assert.equal(shareScopeClaimAllows(OTHER_CLINICS, { patientId: "p1", scope: OTHER_CLINICS }), false);
  });

  it("an event type with no governing scope may not claim a record-share scope (other events are unaffected)", () => {
    assert.equal(shareScopeClaimAllows(null, { patientId: "p1" }), true);
    assert.equal(shareScopeClaimAllows(null, { patientId: "p1", scope: "organization" }), true);
    assert.equal(shareScopeClaimAllows(null, { patientId: "p1", scope: "VISIT_SUMMARY" }), false);
    assert.equal(shareScopeClaimAllows(null, { patientId: "p1", scope: OTHER_CLINICS }), false);
  });
});

describe("D-47 shareStillConsented", () => {
  const grant = (over: Partial<GrantRow> = {}): GrantRow => ({
    tenantId: "t1",
    scope: RecordShareScope.VISIT_SUMMARY,
    granted: true,
    revokedAt: null,
    ...over,
  });
  const visitEvent = (payload: Record<string, unknown> = {}) => ({
    tenantId: "t1",
    type: OUTBOX_EVENT.VISIT_SUMMARY_SHARED,
    target: OUTBOX_TARGET_MARKETPLACE,
    payload: { patientId: "p1", scope: "VISIT_SUMMARY", ...payload },
  });

  it("allowed: consent-backed wired scope, same tenant, active grant", async () => {
    assert.equal(await shareStillConsented(reader(grant()), visitEvent()), true);
    assert.equal(
      await shareStillConsented(reader(grant({ scope: RecordShareScope.PRESCRIPTIONS })), {
        tenantId: "t1",
        type: OUTBOX_EVENT.PRESCRIPTION_SHARED,
        target: OUTBOX_TARGET_MARKETPLACE,
        payload: { patientId: "p1", scope: "PRESCRIPTIONS" },
      }),
      true,
    );
  });

  it("denied: no grant, revoked grant, or a grant from another tenant", async () => {
    assert.equal(await shareStillConsented(reader(null), visitEvent()), false);
    assert.equal(await shareStillConsented(reader(grant({ granted: false })), visitEvent()), false);
    assert.equal(await shareStillConsented(reader(grant({ revokedAt: new Date() })), visitEvent()), false);
    assert.equal(await shareStillConsented(reader(grant({ tenantId: "t2" })), visitEvent()), false);
  });

  it("denied: a grant row whose stored scope is unwired is not an active grant", async () => {
    assert.equal(await shareStillConsented(reader(grant({ scope: OTHER_CLINICS })), visitEvent()), false);
  });

  it("denied: a governed event that claims another/unwired scope is not sent under the wired scope's grant", async () => {
    const withRxGrant = reader(grant());
    assert.equal(await shareStillConsented(withRxGrant, visitEvent({ scope: "PRESCRIPTIONS" })), false);
    assert.equal(await shareStillConsented(reader(grant()), visitEvent({ scope: OTHER_CLINICS })), false);
    assert.equal(await shareStillConsented(reader(grant()), visitEvent({ scope: "SOMETHING_ELSE" })), false);
  });

  it("denied: an unmapped event type that claims SHARE_WITH_OTHER_CLINICS (or any record-share scope) is not sent", async () => {
    for (const scope of [OTHER_CLINICS, "VISIT_SUMMARY", "LAB_RESULTS"]) {
      const row = { tenantId: "t1", type: "SOME_FUTURE_SHARE", target: OUTBOX_TARGET_MARKETPLACE, payload: { patientId: "p1", scope } };
      assert.equal(await shareStillConsented(reader(grant()), row), false, scope);
    }
    // A non-record-share marketplace event (no claim, or an unrelated `scope` field) is not governed here.
    assert.equal(await shareStillConsented(reader(null), { tenantId: "t1", type: "APPOINTMENT_BOOKED", target: OUTBOX_TARGET_MARKETPLACE, payload: { patientId: "p1" } }), true);
    assert.equal(await shareStillConsented(reader(null), { tenantId: "t1", type: "APPOINTMENT_BOOKED", target: OUTBOX_TARGET_MARKETPLACE, payload: { scope: "organization" } }), true);
  });

  it("denied: a governed share without a patient id fails closed; another target is out of scope", async () => {
    assert.equal(await shareStillConsented(reader(grant()), { tenantId: "t1", type: OUTBOX_EVENT.VISIT_SUMMARY_SHARED, target: OUTBOX_TARGET_MARKETPLACE, payload: { scope: "VISIT_SUMMARY" } }), false);
    assert.equal(await shareStillConsented(reader(null), { tenantId: "t1", type: OUTBOX_EVENT.VISIT_SUMMARY_SHARED, target: "LOCAL_AUDIT", payload: { patientId: "p1" } }), true);
  });
});

describe("D-47 revocation cancels queued events that claim the scope", () => {
  const capture = (count = 0) => {
    let args: { where?: { OR?: unknown[]; tenantId?: string; target?: string; status?: unknown } } | undefined;
    const tx = { outboxEvent: { updateMany: async (a: { where?: { OR?: unknown[]; tenantId?: string; target?: string; status?: unknown } }) => { args = a; return { count }; } } };
    return { tx: tx as never, args: () => args };
  };

  it("unwired scope (no mapped event types): a stray event claiming it for this patient is still cancelled", async () => {
    const c = capture(2);
    assert.equal(await cancelQueuedSharesOnRevoke(c.tx, "t1", "p1", OTHER_CLINICS), 2);
    const where = c.args()!.where!;
    assert.equal(where.tenantId, "t1");
    assert.equal(where.target, OUTBOX_TARGET_MARKETPLACE);
    assert.deepEqual(where.status, { in: [OUTBOX_STATUS.PENDING, OUTBOX_STATUS.FAILED] });
    assert.equal(where.OR!.length, 1);
    assert.deepEqual(where.OR![0], {
      AND: [
        { payload: { path: ["scope"], equals: OTHER_CLINICS } },
        {
          OR: [
            { payload: { path: ["patientId"], equals: "p1" } },
            { payload: { path: ["patientRef"], equals: "p1" } },
          ],
        },
      ],
    });
  });

  it("wired scope: mapped event types AND payload scope claims for this patient are cancelled; other scopes are untouched", async () => {
    const c = capture(0);
    await cancelQueuedSharesOnRevoke(c.tx, "t1", "p1", RecordShareScope.VISIT_SUMMARY);
    const or = c.args()!.where!.OR! as { type?: { in: string[] }; AND?: unknown[] }[];
    assert.equal(or.length, 2);
    assert.deepEqual(or[1], {
      type: { in: [OUTBOX_EVENT.VISIT_SUMMARY_SHARED, OUTBOX_EVENT.CARE_PLAN_SUGGESTED] },
      OR: [
        { payload: { path: ["patientId"], equals: "p1" } },
        { payload: { path: ["patientRef"], equals: "p1" } },
      ],
    });
    assert.deepEqual((or[0] as { AND: unknown[] }).AND[0], { payload: { path: ["scope"], equals: RecordShareScope.VISIT_SUMMARY } });
  });
});
