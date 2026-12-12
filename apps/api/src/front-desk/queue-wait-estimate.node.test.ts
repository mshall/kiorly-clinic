import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cairoClock, cairoDayBounds, cairoOffsetMinutes, estimateError, estimateWait, type QueueRow } from "./queue-wait-estimate";

const t = (iso: string) => new Date(iso);
const row = (id: string, o: Partial<QueueRow> = {}): QueueRow => ({ id, startsAt: t("2026-12-14T08:00:00Z"), status: "CHECKED_IN", queueStage: "WAITING", queueTicketNumber: 1, checkedInAt: t("2026-12-14T07:50:00Z"), calledAt: null, ...o });
const now = t("2026-12-14T08:10:00Z");
const base = (day: QueueRow[], mineId: string, o: object = {}) => ({ now, mine: day.find((r) => r.id === mineId)!, day, recentVisitMinutes: [10, 12, 11, 9], scheduledVisitMinutes: 15, lastQueueEventAt: t("2026-12-14T08:05:00Z"), ...o });

describe("Cairo time with DST (Egypt moves its clocks)", () => {
  it("offset is +2 in winter and +3 in summer, and the clock label follows", () => {
    assert.equal(cairoOffsetMinutes(t("2026-12-14T08:10:00Z")), 120);
    assert.equal(cairoOffsetMinutes(t("2026-07-14T08:10:00Z")), 180);
    assert.equal(cairoClock(t("2026-12-14T08:10:00Z")), "10:10");
    assert.equal(cairoClock(t("2026-07-14T08:10:00Z")), "11:10");
  });
  it("the Cairo day is 23 h on the spring change and 25 h on the autumn change, 24 h otherwise", () => {
    const len = (iso: string) => { const b = cairoDayBounds(t(iso)); return (b.end.getTime() - b.start.getTime()) / 3600_000; };
    assert.equal(len("2026-04-24T12:00:00Z"), 23); // last Friday of April 2026
    assert.equal(len("2026-10-29T12:00:00Z"), 25); // last Thursday of October 2026
    assert.equal(len("2026-12-14T12:00:00Z"), 24);
    assert.equal(len("2026-07-14T12:00:00Z"), 24);
  });
  it("a visit at 23:30 Cairo belongs to its own Cairo day, not the next UTC day", () => {
    const b = cairoDayBounds(t("2026-12-14T21:30:00Z")); // 23:30 in Cairo
    assert.equal(b.start.toISOString(), "2026-12-13T22:00:00.000Z");
    assert.equal(b.end.toISOString(), "2026-12-14T22:00:00.000Z");
  });
});

describe("anonymous count ahead and honest range", () => {
  const day = [row("a", { queueStage: "IN_EXAM", queueTicketNumber: 1, calledAt: t("2026-12-14T08:02:00Z") }), row("b", { queueTicketNumber: 2 }), row("c", { queueTicketNumber: 3 }), row("me", { queueTicketNumber: 4 }), row("d", { queueTicketNumber: 5 })];
  it("counts only those before me (in room, called, earlier tickets), never later tickets, cancelled, no-show or completed", () => {
    const extra = [...day, row("x", { status: "CANCELLED", queueTicketNumber: 0 }), row("y", { status: "NO_SHOW", queueStage: null, queueTicketNumber: 0 }), row("z", { status: "COMPLETED", queueStage: null })];
    const e = estimateWait(base(extra, "me"));
    assert.equal(e.aheadCount, 3);
    assert.equal(e.uncertain, false);
    assert.ok(e.rangeMinutes && e.rangeMinutes.low < e.rangeMinutes.high);
    assert.equal(e.computedAtCairo, "10:10");
  });
  it("the output never contains another patient's id, ticket or name", () => {
    const s = JSON.stringify(estimateWait(base(day, "me")));
    for (const secret of ["\"a\"", "\"b\"", "\"c\"", "\"d\"", "ticket", "queueTicketNumber"]) assert.ok(!s.includes(secret), secret);
  });
  it("the range widens with more people ahead and with a clinician delay", () => {
    const one = estimateWait(base([row("b", { queueTicketNumber: 1 }), row("me", { queueTicketNumber: 2 })], "me"));
    const three = estimateWait(base(day, "me"));
    const delayed = estimateWait(base(day, "me", { clinicianDelayMinutes: 30 }));
    assert.ok(three.rangeMinutes!.high > one.rangeMinutes!.high);
    assert.ok(delayed.rangeMinutes!.low >= three.rangeMinutes!.low + 25);
  });
  it("a patient who is called, or first in line, sees a short range and no contact prompt", () => {
    const e = estimateWait(base([row("me", { queueTicketNumber: 1 })], "me"));
    assert.deepEqual([e.aheadCount, e.rangeMinutes, e.contactClinic], [0, { low: 0, high: 10 }, false]);
  });
});

describe("uncertainty is stated, not hidden", () => {
  const day = [row("b", { queueTicketNumber: 1 }), row("me", { queueTicketNumber: 2 })];
  it("stale queue data (nothing has moved for 20+ minutes) -> no number, contact the clinic", () => {
    const e = estimateWait(base(day, "me", { lastQueueEventAt: t("2026-12-14T07:40:00Z") }));
    assert.deepEqual([e.uncertain, e.reason, e.rangeMinutes, e.contactClinic, e.aheadCount], [true, "STALE_QUEUE_DATA", null, true, 1]);
  });
  it("a queue outage (no event at all today) -> NO_QUEUE_DATA", () => {
    assert.equal(estimateWait(base(day, "me", { lastQueueEventAt: null })).reason, "NO_QUEUE_DATA");
  });
  it("not checked in -> NOT_CHECKED_IN; in the room or finished -> NOT_WAITING", () => {
    assert.equal(estimateWait(base([row("me", { queueStage: null, checkedInAt: null, status: "CONFIRMED" })], "me")).reason, "NOT_CHECKED_IN");
    assert.equal(estimateWait(base([row("me", { queueStage: "IN_EXAM" })], "me")).reason, "NOT_WAITING");
    assert.equal(estimateWait(base([row("me", { status: "COMPLETED", queueStage: null })], "me")).reason, "NOT_WAITING");
  });
  it("few completed visits -> a wider range flagged LOW with the contact option; many people ahead and no history at all -> no number", () => {
    const low = estimateWait(base(day, "me", { recentVisitMinutes: [10] }));
    assert.deepEqual([low.confidence, low.uncertain, low.contactClinic], ["LOW", true, true]);
    const many = [1, 2, 3, 4].map((n) => row(`p${n}`, { queueTicketNumber: n })).concat([row("me", { queueTicketNumber: 9 })]);
    assert.equal(estimateWait(base(many, "me", { recentVisitMinutes: [] })).rangeMinutes, null);
  });
  it("a visit in the room running far longer than usual -> CLINICIAN_OVERDUE instead of a confident wait", () => {
    const d = [row("a", { queueStage: "IN_EXAM", queueTicketNumber: 1, calledAt: t("2026-12-14T07:00:00Z") }), row("me", { queueTicketNumber: 2 })];
    assert.equal(estimateWait(base(d, "me")).reason, "CLINICIAN_OVERDUE");
  });
});

describe("estimate error is measurable against the real start", () => {
  it("inside the range = 0; seen early = negative; seen late = positive", () => {
    const madeAt = t("2026-12-14T08:10:00Z");
    assert.deepEqual(estimateError({ madeAt, low: 10, high: 25 }, t("2026-12-14T08:30:00Z")), { actualMinutes: 20, errorMinutes: 0, withinRange: true });
    assert.equal(estimateError({ madeAt, low: 10, high: 25 }, t("2026-12-14T08:15:00Z")).errorMinutes, -5);
    assert.equal(estimateError({ madeAt, low: 10, high: 25 }, t("2026-12-14T08:50:00Z")).errorMinutes, 15);
  });
});
