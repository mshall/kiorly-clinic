import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attributionId, ingestRecoveryEvents, previewRecoveryQueue, type RecoverySourceEvent } from "./revenue-recovery.core";

const t = (iso: string) => new Date(iso);

function ev(over: Partial<RecoverySourceEvent> & Pick<RecoverySourceEvent, "kind" | "sourceEventId">): RecoverySourceEvent {
  return {
    tenantId: "t-a",
    amountMinor: 10000,
    currency: "EGP",
    occurredAt: t("2026-12-01T08:00:00.000Z"),
    ...over,
  };
}

describe("revenue recovery queue", () => {
  it("attributes each unused-slot / no-show / balance event uniquely", () => {
    const a = ev({ kind: "NO_SHOW", sourceEventId: "apt-1" });
    const b = ev({ kind: "NO_SHOW", sourceEventId: "apt-2" });
    const c = ev({ kind: "UNUSED_SLOT", sourceEventId: "apt-1" });
    assert.equal(attributionId(a), "t-a:NO_SHOW:apt-1");
    assert.notEqual(attributionId(a), attributionId(b));
    assert.notEqual(attributionId(a), attributionId(c));
  });

  it("re-ingest of the same source event is skipped; order is deterministic", () => {
    const events = [
      ev({ kind: "UNUSED_SLOT", sourceEventId: "s1", occurredAt: t("2026-12-01T10:00:00.000Z") }),
      ev({ kind: "NO_SHOW", sourceEventId: "n1", occurredAt: t("2026-12-01T09:00:00.000Z") }),
      ev({ kind: "OUTSTANDING_BALANCE", sourceEventId: "inv-1", amountMinor: 20000, occurredAt: t("2026-12-01T11:00:00.000Z") }),
    ];
    const first = ingestRecoveryEvents("t-a", events, [], true);
    assert.equal(first.created.length, 3);
    assert.deepEqual(
      first.queue.map((i) => i.kind),
      ["OUTSTANDING_BALANCE", "NO_SHOW", "UNUSED_SLOT"],
    );
    const again = ingestRecoveryEvents("t-a", events, first.queue, true);
    assert.equal(again.created.length, 0);
    assert.equal(again.skippedDuplicate, 3);
    assert.equal(again.queue.length, 3);
  });

  it("flag OFF blocks ingest; preview still tenant-scopes", () => {
    assert.throws(() => ingestRecoveryEvents("t-a", [ev({ kind: "NO_SHOW", sourceEventId: "n1" })], [], false), (e: Error & { code?: string }) => e.code === "FEATURE_DISABLED");
    assert.throws(
      () => ingestRecoveryEvents("t-a", [ev({ tenantId: "t-b", kind: "NO_SHOW", sourceEventId: "n1" })], [], true),
      (e: Error & { code?: string }) => e.code === "TENANT_MISMATCH",
    );
    const mixed = ingestRecoveryEvents("t-a", [ev({ kind: "NO_SHOW", sourceEventId: "n1" })], [], true).queue.concat(
      ingestRecoveryEvents("t-b", [ev({ tenantId: "t-b", kind: "NO_SHOW", sourceEventId: "n1" })], [], true).queue,
    );
    assert.equal(previewRecoveryQueue("t-a", mixed).length, 1);
    assert.equal(previewRecoveryQueue("t-a", mixed)[0]!.tenantId, "t-a");
  });
});
