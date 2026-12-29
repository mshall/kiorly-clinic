// Q-664 (Q-578 F4): the live board must announce changed rows (called / visit started / new arrival) through an
// aria-live region; the first load announces nothing. Pure summary logic + static page wiring.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { boardChanges, type BoardLike, type BoardRowLike } from "./board-live-summary";

const row = (over: Partial<BoardRowLike> & { appointmentId: string }): BoardRowLike => ({
  ticketNumber: 12,
  patientName: "Mona Hassan",
  clinicianName: "Dr Nadia Fouad",
  queueStage: "WAITING",
  roomLabel: null,
  openEncounterId: null,
  ...over,
});

const board = (waiting: BoardRowLike[], inExam: BoardRowLike[] = []): BoardLike => ({ waiting, inExam });

describe("Q-664 board live summary (Q-578 F4)", () => {
  it("first load and unchanged refresh announce nothing", () => {
    const b = board([row({ appointmentId: "a1" })]);
    assert.deepEqual(boardChanges(null, b), []);
    assert.deepEqual(boardChanges(b, { ...b, waiting: [...b.waiting], inExam: [...b.inExam] }), []);
  });

  it("a ticket that moves to CALLED is announced once", () => {
    const prev = board([row({ appointmentId: "a1", queueStage: "WAITING" })]);
    const next = board([row({ appointmentId: "a1", queueStage: "CALLED" })]);
    const changes = boardChanges(prev, next);
    assert.equal(changes.length, 1);
    assert.deepEqual(changes[0], { kind: "called", appointmentId: "a1", ticketNumber: 12, patientName: "Mona Hassan", clinicianName: "Dr Nadia Fouad", roomLabel: null });
    // already CALLED in the previous snapshot: no repeat announcement
    assert.deepEqual(boardChanges(next, next), []);
  });

  it("a row moving into the exam room is announced as a started visit with its room", () => {
    const called = row({ appointmentId: "a1", queueStage: "CALLED" });
    const inExam = row({ appointmentId: "a1", queueStage: "IN_EXAM", roomLabel: "Room 1", openEncounterId: "e1" });
    const changes = boardChanges(board([called]), board([], [inExam]));
    assert.equal(changes.length, 1);
    assert.deepEqual(changes[0], { kind: "visitStarted", appointmentId: "a1", ticketNumber: 12, patientName: "Mona Hassan", clinicianName: "Dr Nadia Fouad", roomLabel: "Room 1" });
    assert.deepEqual(boardChanges(board([], [inExam]), board([], [inExam])), []);
  });

  it("a newly waiting patient is announced, and combinations keep a stable order", () => {
    const prev = board([row({ appointmentId: "a1", ticketNumber: 10, queueStage: "WAITING" })]);
    const next = board(
      [row({ appointmentId: "a1", ticketNumber: 10, queueStage: "CALLED" }), row({ appointmentId: "a3", ticketNumber: 11, patientName: "Omar Ali", queueStage: "WAITING" })],
      [row({ appointmentId: "a2", ticketNumber: 9, patientName: "Sara Adel", queueStage: "IN_EXAM", roomLabel: "Room 2" })],
    );
    const changes = boardChanges(prev, next);
    assert.deepEqual(changes.map((c) => [c.kind, c.appointmentId]), [["called", "a1"], ["visitStarted", "a2"], ["newWaiting", "a3"]]);
    assert.equal(changes[2]!.ticketNumber, 11);
  });

  it("removed rows and a clinic switch baseline do not produce announcements", () => {
    const prev = board([row({ appointmentId: "a1" })]);
    assert.deepEqual(boardChanges(prev, board([])), []);
  });

  it("front-desk-board-page renders an aria-live summary region and uses boardChanges", () => {
    const page = readFileSync(fileURLToPath(new URL("./front-desk-board-page.tsx", import.meta.url)), "utf8");
    assert.match(page, /from "\.\/board-live-summary"/, "imports boardChanges");
    assert.match(page, /boardChanges\(/, "computes changes on refresh");
    assert.match(page, /data-testid="board-live-region"/, "renders the live region");
    assert.match(page, /role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"|aria-live="polite"[^>]*role="status"[^>]*aria-atomic="true"/, "role=status + aria-live=polite + aria-atomic");
    assert.match(page, /lastBoard\.current/, "keeps the previous snapshot");
  });
});
