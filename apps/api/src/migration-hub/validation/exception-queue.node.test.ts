import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classifyExceptionSeverity,
  createExceptionItem,
  groupExceptionsByEntity,
  hasOpenBlockers,
  resolveException,
  resolveExceptionInQueue,
} from "./exception-queue.core";

test("classifies known codes into BLOCKER/WARN/INFO", () => {
  assert.equal(classifyExceptionSeverity("UNMAPPED_CRITICAL_CLINICAL"), "BLOCKER");
  assert.equal(classifyExceptionSeverity("FINANCIAL_MISMATCH"), "BLOCKER");
  assert.equal(classifyExceptionSeverity("LOW_CONFIDENCE"), "WARN");
  assert.equal(classifyExceptionSeverity("UNUSED_SOURCE"), "INFO");
  assert.equal(classifyExceptionSeverity("UNKNOWN_CODE_XYZ"), "WARN");
});

test("groups exceptions by entity", () => {
  const items = [
    createExceptionItem({ id: "DEMO-EX-1", entity: "patients", code: "MISSING_REQUIRED" }),
    createExceptionItem({ id: "DEMO-EX-2", entity: "invoices", code: "FINANCIAL_MISMATCH" }),
    createExceptionItem({ id: "DEMO-EX-3", entity: "patients", code: "LOW_CONFIDENCE" }),
  ];
  const grouped = groupExceptionsByEntity(items);
  assert.equal(grouped.patients.length, 2);
  assert.equal(grouped.invoices.length, 1);
  assert.equal(hasOpenBlockers(items), true);
});

test("resolve transitions OPEN→RESOLVED and reopen", () => {
  const open = createExceptionItem({
    id: "DEMO-EX-4",
    entity: "patients",
    code: "DUPLICATE_CANDIDATE",
  });
  const resolved = resolveException(open, "RESOLVE");
  assert.equal(resolved.status, "RESOLVED");
  const reopened = resolveException(resolved, "REOPEN");
  assert.equal(reopened.status, "OPEN");
  assert.throws(() => resolveException(open, "REOPEN"), /invalid_exception_transition/);
});

test("queue resolve updates one item", () => {
  const queue = {
    items: [
      createExceptionItem({ id: "DEMO-EX-5", entity: "lots", code: "INVENTORY_MISMATCH" }),
      createExceptionItem({ id: "DEMO-EX-6", entity: "lots", code: "EMPTY_OPTIONAL" }),
    ],
  };
  const next = resolveExceptionInQueue(queue, "DEMO-EX-5", "DEFER");
  assert.equal(next.items[0].status, "DEFERRED");
  assert.equal(next.items[1].status, "OPEN");
  assert.equal(hasOpenBlockers(next.items), true);
});
