import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyBulk, auditControls, normalizeSearch, previewBulk, queryWorklist, RECEPTION_CONTROLS, restoreDraft, type Actor, type BulkOutcome, type WorkItem } from "./worklist.core";

const now = new Date("2026-12-12T10:00:00Z");
const H = 3_600_000;
const row = (id: string, o: Partial<WorkItem> = {}): WorkItem => ({
  id, kind: "UNCONFIRMED_VISIT", branchId: "b1", status: "OPEN", priority: "NORMAL", reason: "VISIT_NOT_CONFIRMED", ownerId: null, ownerRole: "receptionist",
  dueAt: new Date(now.getTime() + H), searchable: [`Patient ${id}`], drilldown: { route: "/appointments/:id", params: { id } }, version: 1, ...o,
});
const desk: Actor = { userId: "u1", role: "receptionist", branchIds: ["b1"], permissions: ["worklist.assign", "worklist.snooze", "worklist.close", "worklist.retry"] };

describe("worklist: query", () => {
  it("normalises Arabic digits, letter variants and Egyptian phone forms", () => {
    assert.equal(normalizeSearch("٠١٠٠١٢٣٤٥٦٧"), "1001234567");
    assert.equal(normalizeSearch("+20 100 123 4567"), "1001234567");
    assert.equal(normalizeSearch("0020 100 123 4567"), "1001234567");
    assert.equal(normalizeSearch("أحمد"), normalizeSearch("احمد"));
    assert.equal(normalizeSearch("فاطمة"), normalizeSearch("فاطمه"));
  });
  it("finds a patient by phone typed in any form and by Arabic name variant", () => {
    const items = [row("a", { searchable: ["أحمد علي", "01001234567"] }), row("b", { searchable: ["Mona", "01112223334"] })];
    assert.deepEqual(queryWorklist(items, desk, { search: "+20 100 123 4567", now }).items.map((i) => i.id), ["a"]);
    assert.deepEqual(queryWorklist(items, desk, { search: "احمد", now }).items.map((i) => i.id), ["a"]);
    assert.deepEqual(queryWorklist(items, desk, { search: "٠١١١٢٢٢٣٣٣٤", now }).items.map((i) => i.id), ["b"]);
  });
  it("orders overdue first, then priority, then due time, then id (deterministic)", () => {
    const items = [row("d", { priority: "LOW" }), row("c", { priority: "URGENT", dueAt: new Date(now.getTime() + 5 * H) }), row("b", { dueAt: new Date(now.getTime() - H) }), row("a", { priority: "HIGH", dueAt: new Date(now.getTime() - 3 * H) })];
    const r = queryWorklist(items, desk, { now });
    assert.deepEqual(r.items.map((i) => i.id), ["a", "b", "c", "d"]);
    assert.equal(r.items[0]!.minutesOverdue, 180);
    assert.deepEqual(queryWorklist([...items].reverse(), desk, { now }).items.map((i) => i.id), ["a", "b", "c", "d"]);
  });
  it("never counts or shows rows of another branch, and refuses a branch filter outside scope", () => {
    const items = [row("a"), row("x", { branchId: "b2" })];
    const r = queryWorklist(items, desk, { now });
    assert.equal(r.total, 1);
    assert.equal(queryWorklist(items, desk, { now, filters: { branchId: "b2" } }).state, "FORBIDDEN");
    assert.equal(queryWorklist(items, { ...desk, branchIds: [] }, { now }).state, "FORBIDDEN");
  });
  it("paginates, clamps the page and caps the page size", () => {
    const items = Array.from({ length: 60 }, (_, i) => row(`r${String(i).padStart(2, "0")}`));
    const p2 = queryWorklist(items, desk, { now, page: 2, pageSize: 25 });
    assert.equal(p2.items.length, 25);
    assert.equal(p2.pageCount, 3);
    assert.equal(queryWorklist(items, desk, { now, page: 99, pageSize: 25 }).page, 3);
    assert.equal(queryWorklist(items, desk, { now, pageSize: 10_000 }).pageSize, 100);
    const all = new Set([1, 2, 3].flatMap((p) => queryWorklist(items, desk, { now, page: p, pageSize: 25 }).items.map((i) => i.id)));
    assert.equal(all.size, 60); // no row repeated or lost across pages
  });
  it("returns a useful empty state: nothing to do versus nothing matches (with what to clear), and an error state", () => {
    assert.equal(queryWorklist([], desk, { now }).state, "EMPTY_NO_WORK");
    const r = queryWorklist([row("a")], desk, { now, search: "zzz", filters: { priorities: ["URGENT"] } });
    assert.equal(r.state, "EMPTY_FILTERED");
    assert.deepEqual(r.clearable.sort(), ["priorities", "search"]);
    assert.deepEqual([queryWorklist(new Error("db down"), desk, { now })].map((x) => [x.state, x.errorCode]), [["ERROR", "SOURCE_UNAVAILABLE"]]);
  });
  it("filters by owner, unassigned, overdue and kind", () => {
    const items = [row("a", { ownerId: "u1" }), row("b"), row("c", { kind: "FAILED_REMINDER", dueAt: new Date(now.getTime() - H) })];
    assert.deepEqual(queryWorklist(items, desk, { now, filters: { ownerId: "u1" } }).items.map((i) => i.id), ["a"]);
    assert.deepEqual(queryWorklist(items, desk, { now, filters: { unassigned: true } }).items.map((i) => i.id).sort(), ["b", "c"]);
    assert.deepEqual(queryWorklist(items, desk, { now, filters: { overdue: true } }).items.map((i) => i.id), ["c"]);
    assert.deepEqual(queryWorklist(items, desk, { now, filters: { kinds: ["FAILED_REMINDER"] } }).items.map((i) => i.id), ["c"]);
  });
});

describe("worklist: bulk actions with preview", () => {
  const items = [row("a"), row("b"), row("u", { priority: "URGENT" }), row("r", { kind: "PENDING_REFUND" }), row("x", { branchId: "b2" }), row("done", { status: "DONE" })];
  it("previews who changes and who is skipped and why; money kinds and other branches are never bulk", () => {
    const p = previewBulk(items, desk, "SNOOZE", ["a", "b", "u", "r", "x", "done", "nope", "a"], { reason: "waiting for callback" });
    assert.equal(p.allowed, true);
    assert.deepEqual(p.eligible.map((e) => e.id), ["a", "b"]);
    const why = Object.fromEntries(p.skipped.map((s) => [s.id + (s.reason === "DUPLICATE_SELECTION" ? "#dup" : ""), s.reason]));
    assert.equal(why["u"], "PRIORITY_EXCLUDED");
    assert.equal(why["r"], "NOT_BULK_ELIGIBLE");
    assert.equal(why["x"], "OUT_OF_SCOPE");
    assert.equal(why["done"], "NOT_OPEN");
    assert.equal(why["nope"], "NOT_FOUND");
    assert.equal(why["a#dup"], "DUPLICATE_SELECTION");
  });
  it("needs the permission and a reason where the rule says so", () => {
    assert.equal(previewBulk(items, { ...desk, permissions: [] }, "ASSIGN", ["a"], { assigneeId: "u9" }).denied, "MISSING_PERMISSION");
    assert.equal(previewBulk(items, desk, "SNOOZE", ["a"], {}).denied, "REASON_REQUIRED");
    assert.equal(previewBulk(items, desk, "MARK_DONE", ["r"], { reason: "x" }).denied, "NOTHING_ELIGIBLE");
  });
  it("applies once: same key replays the first outcome, stale preview and moved versions are refused or reported", () => {
    const ledger = new Map<string, BulkOutcome>();
    const p = previewBulk(items, desk, "ASSIGN", ["a", "b"], { assigneeId: "u9" });
    assert.deepEqual(applyBulk(p, "bad", "k1", new Map(), ledger), { error: "PREVIEW_STALE" });
    assert.deepEqual(applyBulk(p, p.hash, " ", new Map(), ledger), { error: "KEY_REQUIRED" });
    const versions = new Map([["a", 1], ["b", 2]]); // b moved on after the preview
    const first = applyBulk(p, p.hash, "k1", versions, ledger) as BulkOutcome;
    assert.deepEqual([first.applied, first.conflicts, first.replayed], [["a"], ["b"], false]);
    const again = applyBulk(p, p.hash, "k1", new Map([["a", 1], ["b", 1]]), ledger) as BulkOutcome;
    assert.deepEqual([again.applied, again.conflicts, again.replayed], [["a"], ["b"], true]);
    assert.equal(ledger.size, 1);
  });
  it("a preview hash changes if the selection or the assignee changes", () => {
    const a = previewBulk(items, desk, "ASSIGN", ["a", "b"], { assigneeId: "u9" });
    assert.notEqual(a.hash, previewBulk(items, desk, "ASSIGN", ["a"], { assigneeId: "u9" }).hash);
    assert.notEqual(a.hash, previewBulk(items, desk, "ASSIGN", ["a", "b"], { assigneeId: "u8" }).hash);
  });
});

describe("worklist: drafts and controls", () => {
  it("restores a draft, flags a conflict when the record moved, expires old drafts", () => {
    const d = { key: "visit:1", baseVersion: 3, value: { note: "call back" }, savedAt: new Date(now.getTime() - H) };
    assert.deepEqual(restoreDraft(d, 3, now), { kind: "RESTORED", value: { note: "call back" } });
    const c = restoreDraft(d, 4, now);
    assert.equal(c.kind, "CONFLICT");
    assert.equal(restoreDraft(d, 3, new Date(now.getTime() + 100 * H)).kind, "EXPIRED");
    assert.equal(restoreDraft(undefined, 1, now).kind, "NONE");
  });
  it("has no dead control and no shortcut collision in the reception map", () => {
    const a = auditControls(RECEPTION_CONTROLS);
    assert.deepEqual(a.dead, []);
    assert.deepEqual(a.shortcutCollisions, []);
    assert.deepEqual(auditControls([{ id: "x" }, { id: "y", disabled: true }, { id: "z", shortcut: "n", handler: "h" }, { id: "w", shortcut: "N", handler: "h" }]), { dead: ["x", "y"], shortcutCollisions: [["z", "w"]] });
  });
});
