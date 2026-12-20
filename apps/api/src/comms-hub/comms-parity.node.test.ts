/** CM02 parity aggregation: families, mismatch kinds, coverage and sample size decide the verdict; queued rows and non-routable templates are left out. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aggregateParity, type ParityRow } from "./comms-parity";

const w = { from: new Date("2026-12-01T00:00:00Z"), to: new Date("2026-12-04T00:00:00Z") };
const sh = (match: boolean, extra: Record<string, unknown> = {}) => ({ commsShadow: { match, legacyChannel: "WHATSAPP", hubChannel: "WHATSAPP", legacySuppressed: false, hubSuppressed: false, ...extra } });
let n = 0;
const row = (templateKey: string | null, metadata: unknown, status = "SENT"): ParityRow => ({ id: `om${++n}`, templateKey, status, metadata });

describe("CM02 SHADOW parity aggregation", () => {
  it("parity holds only with full coverage, no mismatch and enough samples", () => {
    const rows = Array.from({ length: 30 }, () => row("appointment_reminder_whatsapp", sh(true)));
    assert.equal(aggregateParity(rows, w).families.reminders.verdict, "PARITY_HOLDS");
    assert.equal(aggregateParity(rows.slice(0, 29), w).families.reminders.verdict, "SAMPLE_TOO_SMALL");
    assert.equal(aggregateParity([...rows, row("recall_6m", null)], w).families.reminders.verdict, "INCOMPLETE_COVERAGE");
    assert.equal(aggregateParity([], w).families.reminders.verdict, "NO_TRAFFIC");
  });

  it("every mismatch kind is counted with sample ids; a family with any mismatch never holds", () => {
    const r = aggregateParity([
      row("appointment_confirm", sh(false, { hubChannel: "SMS" })),
      row("appointment_confirm", sh(false, { hubSuppressed: true })),
      row("kiorly_booking", sh(false, { legacySuppressed: true })),
      row("waitlist_slot_offer", sh(false, { hubError: "TEMPLATE_NOT_APPROVED" })),
      ...Array.from({ length: 40 }, () => row("appointment_confirm", sh(true))),
    ], w);
    const c = r.families.confirmations;
    assert.deepEqual(c.mismatchKinds, { CHANNEL_DIFFERS: 1, HUB_WOULD_SUPPRESS: 1, HUB_WOULD_SEND_LEGACY_SUPPRESSED: 1, HUB_REFUSED: 1 });
    assert.deepEqual(c.hubRefusalCodes, { TEMPLATE_NOT_APPROVED: 1 });
    assert.equal(c.sampleMismatchIds.length, 4);
    assert.equal(c.verdict, "MISMATCHES");
  });

  it("families map by template; queued rows wait; templates without a hub purpose are counted apart; no message content in the report", () => {
    const r = aggregateParity([
      row("password_reset", sh(true)), row("weekly_report", sh(true)), row("owner_shift_summary", sh(true)), row("prescription_ready", sh(true)),
      row("appointment_reminder_whatsapp", null, "QUEUED"), row("some_custom_template", sh(true)), row(null, null),
    ], w);
    assert.equal(r.families.otp.messages, 1);
    assert.equal(r.families.ownerDigests.messages, 2);
    assert.equal(r.families.receipts.messages, 1);
    assert.equal(r.families.reminders.messages, 0, "queued rows are not final yet");
    assert.equal(r.notRoutable, 2);
    assert.doesNotMatch(JSON.stringify(r), /\+20|body|toPhone|synthetic/);
  });
});
