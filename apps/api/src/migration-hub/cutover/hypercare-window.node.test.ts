import assert from "node:assert/strict";
import { test } from "node:test";
import {
  closeHypercareWindow,
  evaluateHypercareExit,
  openHypercareWindow,
  triageHypercareIssue,
} from "./hypercare-window.core";

test("opens hypercare with planned close and fails closed on bad input", () => {
  const ok = openHypercareWindow({
    projectId: "proj-1",
    openedAt: "2026-12-14T10:00:00.000Z",
    durationDays: 14,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.window.status, "OPEN");
    assert.equal(ok.window.plannedCloseAt, "2026-12-28T10:00:00.000Z");
    assert.equal(ok.window.closedAt, null);
  }

  assert.equal(openHypercareWindow({ projectId: "", openedAt: "2026-12-14T10:00:00.000Z" }).ok, false);
  assert.equal(openHypercareWindow({ projectId: "p", openedAt: "not-a-date" }).ok, false);
});

test("caps duration at 30 days", () => {
  const r = openHypercareWindow({
    projectId: "proj-1",
    openedAt: "2026-01-01T00:00:00.000Z",
    durationDays: 90,
  });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.window.plannedCloseAt, "2026-01-31T00:00:00.000Z");
});

test("triages severity codes with fail-closed escalation for care/money blockers", () => {
  const sev1 = triageHypercareIssue({
    category: "CLINICAL_SAFETY",
    blocksCareOrMoney: true,
    widespread: true,
    workaroundAvailable: false,
  });
  assert.equal(sev1.severity, "SEV1");
  assert.equal(sev1.escalate, true);
  assert.ok(sev1.code.startsWith("HC_SEV1_"));

  const sev2 = triageHypercareIssue({
    category: "FINANCIAL",
    blocksCareOrMoney: true,
    widespread: false,
    workaroundAvailable: true,
  });
  assert.equal(sev2.severity, "SEV2");

  const sev4 = triageHypercareIssue({
    category: "TRAINING",
    blocksCareOrMoney: false,
    widespread: false,
  });
  assert.equal(sev4.severity, "SEV4");
  assert.equal(sev4.escalate, false);
});

test("exit criteria require reviews, clear integrity, and no open SEV1/2", () => {
  const opened = openHypercareWindow({
    projectId: "proj-1",
    openedAt: "2026-12-01T00:00:00.000Z",
    durationDays: 14,
  });
  assert.equal(opened.ok, true);
  if (!opened.ok) return;

  const blocked = evaluateHypercareExit({
    window: opened.window,
    now: "2026-12-15T00:00:00.000Z",
    openSev1Count: 1,
    openSev2Count: 0,
    criticalIntegrityClear: true,
    day1ReviewDone: true,
    day7ReviewDone: true,
    providerExitSignOff: true,
    sourceSystemRetained: true,
  });
  assert.equal(blocked.canExit, false);
  assert.ok(blocked.blockers.some((b) => b.startsWith("open_sev1")));

  const unknown = evaluateHypercareExit({
    window: opened.window,
    now: "2026-12-15T00:00:00.000Z",
  });
  assert.equal(unknown.canExit, false);
  assert.ok(unknown.blockers.includes("sev1_count_unknown"));

  const ready = {
    window: opened.window,
    now: "2026-12-15T00:00:00.000Z",
    openSev1Count: 0,
    openSev2Count: 0,
    criticalIntegrityClear: true,
    day1ReviewDone: true,
    day7ReviewDone: true,
    providerExitSignOff: true,
    sourceSystemRetained: true,
  };
  const exit = evaluateHypercareExit(ready);
  assert.equal(exit.canExit, true);

  const closed = closeHypercareWindow(ready);
  assert.equal(closed.ok, true);
  if (closed.ok) {
    assert.equal(closed.window.status, "CLOSED");
    assert.equal(closed.window.closedAt, "2026-12-15T00:00:00.000Z");
  }
});

test("refuses close when source was destroyed during hypercare", () => {
  const opened = openHypercareWindow({
    projectId: "proj-1",
    openedAt: "2026-12-01T00:00:00.000Z",
  });
  assert.equal(opened.ok, true);
  if (!opened.ok) return;

  const r = closeHypercareWindow({
    window: opened.window,
    now: "2026-12-20T00:00:00.000Z",
    openSev1Count: 0,
    openSev2Count: 0,
    criticalIntegrityClear: true,
    day1ReviewDone: true,
    day7ReviewDone: true,
    providerExitSignOff: true,
    sourceSystemRetained: false,
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.blockers.includes("source_must_be_retained_through_hypercare"));
});
